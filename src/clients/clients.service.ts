import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, NotFoundException, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { promises as fs } from 'fs';
import { join } from 'path';
import { In, IsNull, MoreThanOrEqual, Repository } from 'typeorm';
import { AnalysisResult, AnalysisService } from '../analysis/analysis.service';
import { ChartRendererService } from '../charts/chart-renderer.service';
import { isMarketClosed } from '../common/forex';
import { TradeIdea } from '../common/types';
import { TwelveDataService } from '../market-data/twelve-data.service';
import { PairsService } from '../pairs/pairs.service';
import { SettingsService } from '../settings/settings.service';
import { ActivityLogService } from '../signals/activity-log.service';
import { expiryOutcome, priceAt } from '../signals/result-evaluator';
import { CHARTS_DIR, startOfUtcDay } from '../signals/signals.service';
import { ClientAuthService } from './client-auth.service';
import { ClientSignal, ClientSignalKind } from './client-signal.entity';
import { CLIENT_DICTIONARIES } from './i18n';
import { leanIdea } from './lean';
import { CLIENT_LANGS, ClientLang, ClientUser } from './client-user.entity';
import { computeQuota, effectiveLimits, HardQuota, hardQuota, Quota } from './quota';
import { pickCandidates, scoreCandles } from './rank';

/** Expired signals the timer missed (e.g. after a restart) are settled from 1-min candles this long after expiry. */
const RECOVERY_AFTER_MS = 90_000;
const LOGIN_RE = /^[a-z0-9._-]{3,32}$/;
/** Pairs hard analytics ranks for real (one candle request each) before the full analysis of the strongest. */
const HARD_CANDIDATES = 3;
const HARD_CANDLES = 120;

export interface ClientInput {
  name?: string;
  login?: string;
  password?: string;
  note?: string;
  language?: string;
  enabled?: boolean;
  signalsPerDay?: number | string | null;
  cooldownMinutes?: number | string | null;
  hardPerDay?: number | string | null;
}

/** "" / null = use the default; otherwise a whole number ≥ 0. */
function limitValue(v: unknown, field: string): number | null {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new BadRequestException(`${field} must be a whole number ≥ 0 (or empty for the default)`);
  return n;
}

const expiryTime = (s: ClientSignal) => (s.expiresAt ?? new Date(s.createdAt.getTime() + (s.expiryMinutes ?? 0) * 60_000)).getTime();

@Injectable()
export class ClientsService implements OnModuleInit, OnApplicationShutdown {
  /** Clients with an analysis running — a double click must not run (or charge) twice. */
  private readonly busy = new Set<number>();
  private readonly timers = new Map<number, NodeJS.Timeout>();
  private readonly settling = new Set<number>();
  private recovery?: NodeJS.Timeout;

  constructor(
    @InjectRepository(ClientUser) private readonly users: Repository<ClientUser>,
    @InjectRepository(ClientSignal) private readonly signals: Repository<ClientSignal>,
    private readonly auth: ClientAuthService,
    private readonly settings: SettingsService,
    private readonly pairs: PairsService,
    private readonly analysis: AnalysisService,
    private readonly charts: ChartRendererService,
    private readonly market: TwelveDataService,
    private readonly log: ActivityLogService,
  ) {}

  async onModuleInit() {
    const open = await this.signals.find({ where: { status: 'OPEN', style: 'expiry' } });
    open.filter((s) => expiryTime(s) > Date.now()).forEach((s) => this.scheduleSettle(s));
    this.recovery = setInterval(() => void this.settleExpired(), 60_000);
  }

  onApplicationShutdown() {
    this.timers.forEach((t) => clearTimeout(t));
    clearInterval(this.recovery);
  }

  // ---------- quota ----------

  async quota(user: ClientUser): Promise<Quota> {
    const usedToday = await this.countToday(user.id, 'normal');
    return computeQuota(effectiveLimits(user, this.settings.get('clients')), usedToday, user.lastAnalysisAt);
  }

  async hardQuota(user: ClientUser): Promise<HardQuota> {
    return hardQuota(effectiveLimits(user, this.settings.get('clients')), await this.countToday(user.id, 'hard'));
  }

  private countToday(clientId: number, kind: ClientSignalKind) {
    return this.signals.count({ where: { clientId, kind, createdAt: MoreThanOrEqual(startOfUtcDay()) } });
  }

  // ---------- admin ----------

  async list() {
    const users = await this.users.find({ order: { createdAt: 'DESC' } });
    const today = users.length
      ? await this.signals
          .createQueryBuilder('s')
          .select('s.clientId', 'clientId')
          .addSelect('s.kind', 'kind')
          .addSelect('COUNT(*)', 'n')
          .where({ clientId: In(users.map((u) => u.id)), createdAt: MoreThanOrEqual(startOfUtcDay()) })
          .groupBy('s.clientId')
          .addGroupBy('s.kind')
          .getRawMany<{ clientId: number; kind: ClientSignalKind; n: string }>()
      : [];
    const used = (id: number, kind: ClientSignalKind) => Number(today.find((r) => Number(r.clientId) === id && r.kind === kind)?.n ?? 0);
    const defaults = this.settings.get('clients');
    const items = users.map((u) => {
      const limits = effectiveLimits(u, defaults);
      return { ...this.publicUser(u), quota: computeQuota(limits, used(u.id, 'normal'), u.lastAnalysisAt), hardQuota: hardQuota(limits, used(u.id, 'hard')) };
    });
    return {
      items,
      total: users.length,
      active: users.filter((u) => u.enabled).length,
      signalsToday: today.reduce((a, r) => a + Number(r.n), 0),
    };
  }

  async create(input: ClientInput) {
    const login = String(input.login ?? '').toLowerCase().trim();
    if (!LOGIN_RE.test(login)) throw new BadRequestException('Login: 3-32 characters, letters, digits, dot, dash or underscore');
    const password = String(input.password ?? '');
    if (password.length < 6) throw new BadRequestException('Password must be at least 6 characters');
    if (await this.users.findOneBy({ login })) throw new ConflictException(`Login "${login}" is already taken`);
    const user = this.users.create({
      login,
      passwordHash: await this.auth.hash(password),
      name: String(input.name ?? '').trim().slice(0, 80) || login,
      note: String(input.note ?? '').trim().slice(0, 500),
      language: this.lang(input.language),
      enabled: input.enabled ?? true,
      signalsPerDay: limitValue(input.signalsPerDay, 'Signals per day'),
      cooldownMinutes: limitValue(input.cooldownMinutes, 'Cooldown'),
      hardPerDay: limitValue(input.hardPerDay, 'Hard analytics per day'),
    });
    await this.users.save(user);
    this.log.add('info', `Client account created: ${login}`);
    return this.publicUser(user);
  }

  async update(id: number, input: ClientInput) {
    const user = await this.get(id);
    if (input.name !== undefined) user.name = String(input.name).trim().slice(0, 80) || user.login;
    if (input.note !== undefined) user.note = String(input.note).trim().slice(0, 500);
    if (input.language !== undefined) user.language = this.lang(input.language);
    if (input.signalsPerDay !== undefined) user.signalsPerDay = limitValue(input.signalsPerDay, 'Signals per day');
    if (input.cooldownMinutes !== undefined) user.cooldownMinutes = limitValue(input.cooldownMinutes, 'Cooldown');
    if (input.hardPerDay !== undefined) user.hardPerDay = limitValue(input.hardPerDay, 'Hard analytics per day');
    if (input.enabled !== undefined && !!input.enabled !== user.enabled) {
      user.enabled = !!input.enabled;
      // Disabling logs the client out everywhere.
      if (!user.enabled) user.tokenVersion++;
    }
    await this.users.save(user);
    return this.publicUser(user);
  }

  async setPassword(id: number, password: string) {
    if (String(password ?? '').length < 6) throw new BadRequestException('Password must be at least 6 characters');
    const user = await this.get(id);
    user.passwordHash = await this.auth.hash(password);
    user.tokenVersion++;
    await this.users.save(user);
    return this.publicUser(user);
  }

  /** Clears the cooldown so the client can analyse right away (the daily count stays). */
  async resetCooldown(id: number) {
    const user = await this.get(id);
    user.lastAnalysisAt = null;
    await this.users.save(user);
    return this.publicUser(user);
  }

  async remove(id: number) {
    const user = await this.get(id);
    const signals = await this.signals.findBy({ clientId: id });
    await Promise.all(signals.filter((s) => s.imageFile).map((s) => fs.unlink(join(CHARTS_DIR, s.imageFile!)).catch(() => undefined)));
    signals.forEach((s) => clearTimeout(this.timers.get(s.id)));
    await this.signals.delete({ clientId: id });
    await this.users.remove(user);
    this.log.add('info', `Client account deleted: ${user.login}`);
  }

  async setLanguage(user: ClientUser, language: string) {
    user.language = this.lang(language);
    await this.users.update(user.id, { language: user.language });
    return user.language;
  }

  history(clientId: number, limit = 30) {
    return this.signals.find({ where: { clientId }, order: { createdAt: 'DESC' }, take: Math.min(100, limit) });
  }

  async chart(clientId: number, signalId: number) {
    const s = await this.signals.findOneBy({ id: signalId, clientId });
    if (!s?.imageFile) throw new NotFoundException('Chart not found');
    return fs.readFile(join(CHARTS_DIR, s.imageFile));
  }

  // ---------- analysis ----------

  /**
   * Runs a real analysis of one pair for a client. A signal counts towards the daily limit and starts the cooldown;
   * "no clear setup", a closed market or a failed analysis cost nothing.
   */
  async analyze(user: ClientUser, pairId: number) {
    return this.exclusive(user, async () => {
      const quota = await this.quota(user);
      if (quota.blocked) throw new HttpException({ message: quota.blocked, quota }, HttpStatus.TOO_MANY_REQUESTS);
      const pair = await this.pairs.get(pairId);
      if (!pair.enabled) throw new BadRequestException({ message: 'pair_unavailable' });
      if (isMarketClosed()) return { result: 'closed' as const, pair: pair.symbol, quota };

      const result = await this.runAnalysis(user, pair.symbol).catch(() => {
        throw new HttpException({ message: 'analysis_failed' }, HttpStatus.BAD_GATEWAY);
      });
      const pick = this.toIdea(user, pair.symbol, result, this.settings.get('clients').leanSignals);
      if (!pick) return { result: 'none' as const, pair: pair.symbol, confidence: result.idea.confidence, quota };

      const signal = await this.saveSignal(user, pair.symbol, result, pick.idea, 'normal');
      const now = signal.createdAt ?? new Date();
      user.lastAnalysisAt = now;
      await this.users.update(user.id, { lastAnalysisAt: now });
      this.log.add('info', `Client ${user.login}: ${pair.symbol} ${signal.direction} (${pick.lean ? 'lean ' : ''}${signal.confidence}%)`);
      return { result: 'signal' as const, pair: pair.symbol, signal, quota: await this.quota(user) };
    });
  }

  /**
   * Hard analytics: ranks a few awake pairs by how clearly they trend (one cheap candle fetch each), then runs the
   * full analysis on the strongest and always gives a signal. Own daily limit, no cooldown, never touches the normal one.
   */
  async hardAnalyze(user: ClientUser) {
    return this.exclusive(user, async () => {
      const hard = await this.hardQuota(user);
      if (hard.blocked) throw new HttpException({ message: hard.blocked, hard }, HttpStatus.TOO_MANY_REQUESTS);
      if (isMarketClosed()) return { result: 'closed' as const, hard };

      const g = this.settings.get('general');
      const params = { ...this.settings.get('custom'), atrPeriod: this.settings.get('risk').atrPeriod };
      const symbols = (await this.pairs.enabled()).map((p) => p.symbol);
      const recent = (await this.history(user.id, 3)).map((s) => s.pair);
      const candidates = pickCandidates(symbols, recent, HARD_CANDIDATES);
      const scored: { symbol: string; score: number }[] = [];
      for (const symbol of candidates) {
        try {
          scored.push({ symbol, score: scoreCandles(await this.market.getCandles(symbol, g.timeframe, HARD_CANDLES, { priority: true }), params) });
        } catch {
          // A pair whose data didn't load is simply not a candidate.
        }
      }
      scored.sort((a, b) => b.score - a.score);

      for (const { symbol } of scored) {
        const result = await this.runAnalysis(user, symbol).catch(() => null);
        const pick = result && this.toIdea(user, symbol, result, true);
        if (!result || !pick) continue;
        const signal = await this.saveSignal(user, symbol, result, pick.idea, 'hard');
        this.log.add('info', `Client ${user.login}: HARD → ${symbol} ${signal.direction} (${pick.lean ? 'lean ' : ''}${signal.confidence}%), checked ${scored.map((x) => x.symbol).join(', ')}`);
        return { result: 'signal' as const, pair: symbol, signal, checked: scored.map((x) => x.symbol), hard: await this.hardQuota(user) };
      }
      throw new HttpException({ message: 'analysis_failed' }, HttpStatus.BAD_GATEWAY);
    });
  }

  /** One analysis at a time per client — a double click must not run (or charge) twice. */
  private async exclusive<T>(user: ClientUser, fn: () => Promise<T>): Promise<T> {
    if (!this.settings.get('clients').enabled) throw new HttpException({ message: 'app_disabled' }, HttpStatus.SERVICE_UNAVAILABLE);
    if (this.busy.has(user.id)) throw new ConflictException({ message: 'busy' });
    this.busy.add(user.id);
    try {
      return await fn();
    } finally {
      this.busy.delete(user.id);
    }
  }

  private async runAnalysis(user: ClientUser, symbol: string) {
    try {
      return await this.analysis.analyze(symbol, this.settings.get('general').mode, { priority: true, language: user.language });
    } catch (err: any) {
      this.log.add('warn', `Client ${user.login}: analysis of ${symbol} failed — ${err.message}`);
      throw err;
    }
  }

  /** The analysis' own idea when it is clear enough, else (when allowed) the direction the indicators lean to. */
  private toIdea(user: ClientUser, symbol: string, result: AnalysisResult, allowLean: boolean): { idea: TradeIdea; lean: boolean } | null {
    const idea = result.idea;
    if (idea.direction !== 'NONE' && idea.confidence >= this.analysis.minConfidence(result.mode)) return { idea, lean: false };
    if (!allowLean) return null;
    const expiry = this.settings.get('general').signalStyle === 'expiry';
    const leaned = leanIdea(symbol, result, { risk: this.settings.get('risk'), expiry, texts: CLIENT_DICTIONARIES[user.language].lean });
    return leaned && leaned.direction !== 'NONE' ? { idea: leaned, lean: true } : null;
  }

  /** Renders the chart, stores the signal and (expiry style) schedules its result. */
  private async saveSignal(user: ClientUser, symbol: string, result: AnalysisResult, idea: TradeIdea, kind: ClientSignalKind) {
    const g = this.settings.get('general');
    const custom = this.settings.get('custom');
    const direction = idea.direction as 'BUY' | 'SELL';
    const expiry = g.signalStyle === 'expiry';
    const entry = expiry ? await this.entryPrice(symbol, result.quote, idea.entry) : idea.entry;
    const expiryMinutes = expiry ? Math.max(1, Math.round(g.expiryMinutes)) : null;
    const png = this.charts.renderPng({
      pair: symbol,
      timeframe: result.timeframe,
      candles: result.candles,
      indicators: result.indicators,
      emaLabels: [`EMA ${custom.emaFast}`, `EMA ${custom.emaSlow}`],
      signal: { ...idea, direction },
    });
    await fs.mkdir(CHARTS_DIR, { recursive: true });
    const imageFile = `client-${user.id}-${symbol.replace('/', '')}-${Date.now()}.png`;
    await fs.writeFile(join(CHARTS_DIR, imageFile), png);

    const now = new Date();
    const signal = await this.signals.save(
      this.signals.create({
        clientId: user.id,
        pair: symbol,
        kind,
        direction,
        confidence: idea.confidence,
        entry,
        stopLoss: idea.stopLoss,
        takeProfit1: idea.takeProfit1,
        takeProfit2: idea.takeProfit2,
        mode: result.mode,
        timeframe: result.timeframe,
        style: expiry ? 'expiry' : 'forex',
        expiryMinutes,
        expiresAt: expiryMinutes ? new Date(now.getTime() + expiryMinutes * 60_000) : null,
        reasoning: idea.reasoning,
        imageFile,
      }),
    );
    if (expiry) this.scheduleSettle(signal);
    return signal;
  }

  private async entryPrice(symbol: string, quote: { price: number; at: number } | undefined, fallback: number) {
    if (quote && Date.now() - quote.at < 15_000) return quote.price;
    return this.market.getPrice(symbol, { priority: true }).catch(() => quote?.price ?? fallback);
  }

  // ---------- results (expiry style) ----------

  private scheduleSettle(s: ClientSignal) {
    const at = expiryTime(s);
    this.market.reserve(at);
    clearTimeout(this.timers.get(s.id));
    this.timers.set(
      s.id,
      setTimeout(() => {
        this.timers.delete(s.id);
        void this.settle(s.id, () => this.market.getPrice(s.pair, { priority: true }));
      }, Math.max(0, at - Date.now())),
    );
  }

  /** Recovery for expiry signals the timer didn't settle, priced from the 1-min candle at expiry. */
  private async settleExpired() {
    const open = await this.signals.find({ where: { status: 'OPEN', style: 'expiry', closedAt: IsNull() } });
    const now = Date.now();
    for (const s of open) {
      const at = expiryTime(s);
      if (now - at < RECOVERY_AFTER_MS) continue;
      await this.settle(s.id, async () => {
        const minutes = Math.ceil((now - at) / 60_000) + 3;
        // Older than the candle window: give up rather than retry forever.
        if (minutes > 5000) return NaN;
        return priceAt(await this.market.getCandles(s.pair, '1min', minutes), at, now);
      });
    }
  }

  private async settle(id: number, priceAtExpiry: () => Promise<number | null>) {
    if (this.settling.has(id)) return;
    this.settling.add(id);
    try {
      const s = await this.signals.findOneBy({ id });
      if (!s || s.closedAt) return;
      const price = await priceAtExpiry();
      if (price == null) return;
      s.closedAt = new Date();
      if (Number.isFinite(price)) {
        s.status = expiryOutcome(s.direction, s.entry, price);
        s.exitPrice = price;
      } else {
        s.status = 'EXPIRED';
      }
      await this.signals.save(s);
    } catch (err: any) {
      this.log.add('warn', `Client signal #${id}: result failed — ${err.message}`);
    } finally {
      this.settling.delete(id);
    }
  }

  // ---------- helpers ----------

  private async get(id: number) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('Client not found');
    return user;
  }

  private lang(v: unknown): ClientLang {
    return CLIENT_LANGS.includes(v as ClientLang) ? (v as ClientLang) : 'en';
  }

  /** Account fields safe to send to a browser. */
  publicUser(u: ClientUser) {
    const { passwordHash: _hash, tokenVersion: _v, ...rest } = u;
    return rest;
  }
}
