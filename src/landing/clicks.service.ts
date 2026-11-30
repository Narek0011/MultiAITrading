import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { LessThan, Repository } from 'typeorm';
import { Click } from './click.entity';
import { CLICK_TARGETS, ClickGuard, cleanClick } from './clicks';
import { visitorCountry } from './geo-lang';
import { clientIp, deviceOf, isBot, KEEP_DAYS, VisitPeriod, visitPeriodStart } from './visits';
import { VisitsService } from './visits.service';

const DAY_MS = 24 * 3_600_000;

/** Counts clicks on the landing page's Telegram buttons (support chat, bot, channel, news) for Admin → Button clicks. */
@Injectable()
export class ClicksService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ClicksService.name);
  private readonly guard = new ClickGuard();
  private cleanup: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(Click) private readonly repo: Repository<Click>,
    private readonly visits: VisitsService,
  ) {}

  onModuleInit() {
    void this.prune();
    this.cleanup = setInterval(() => void this.prune(), DAY_MS);
  }

  onModuleDestroy() {
    if (this.cleanup) clearInterval(this.cleanup);
  }

  /** Saves a click in the background. Bots, unknown buttons, double taps and floods are ignored. */
  record(req: Request, body: unknown) {
    const click = cleanClick(body);
    const ua = String(req.headers['user-agent'] ?? '');
    if (!click || isBot(ua)) return;
    const ip = clientIp(req);
    if (!ip || !this.guard.allow(ip, `${click.target}:${click.place}`)) return;
    void (async () => {
      const source = await this.visits.latestSource(ip).catch(() => null);
      await this.repo.save(this.repo.create({ ip, country: visitorCountry(req), ...click, source, device: deviceOf(ua) }));
    })().catch((err) => this.logger.warn(`Click not saved: ${err.message}`));
  }

  /** Clicks and people per button type, per day, per button, support by country and source, and the latest support clicks. */
  async summary(period: VisitPeriod) {
    const from = visitPeriodStart(period);
    const base = () => this.repo.createQueryBuilder('c').where('c.createdAt >= :from', { from });
    const support = () => base().andWhere("c.target = 'support'");
    const n = (v: unknown) => Number(v ?? 0);

    const [totals, perDay, places, countries, sources, recent, visitors] = await Promise.all([
      base().select('c.target', 'target').addSelect('COUNT(*)', 'clicks').addSelect('COUNT(DISTINCT c.ip)', 'people').groupBy('c.target').getRawMany(),
      base()
        .select(`to_char(date_trunc('day', c.createdAt AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`, 'day')
        .addSelect('c.target', 'target')
        .addSelect('COUNT(DISTINCT c.ip)', 'people')
        .addSelect('COUNT(*)', 'clicks')
        .groupBy('day')
        .addGroupBy('c.target')
        .orderBy('day', 'ASC')
        .getRawMany(),
      base()
        .select('c.target', 'target')
        .addSelect('c.place', 'place')
        .addSelect('COUNT(*)', 'clicks')
        .addSelect('COUNT(DISTINCT c.ip)', 'people')
        .groupBy('c.target')
        .addGroupBy('c.place')
        .orderBy('clicks', 'DESC')
        .getRawMany(),
      support().select('c.country', 'country').addSelect('COUNT(DISTINCT c.ip)', 'people').addSelect('COUNT(*)', 'clicks').groupBy('c.country').orderBy('people', 'DESC').getRawMany(),
      support().select('c.source', 'source').addSelect('COUNT(DISTINCT c.ip)', 'people').addSelect('COUNT(*)', 'clicks').groupBy('c.source').orderBy('people', 'DESC').getRawMany(),
      support()
        .select(['c.createdAt AS "at"', 'c.country AS "country"', 'c.device AS "device"', 'c.source AS "source"', 'c.place AS "place"', 'c.lang AS "lang"'])
        .orderBy('c.createdAt', 'DESC')
        .limit(50)
        .getRawMany(),
      this.visits.uniqueVisitors(from),
    ]);

    const byTarget = Object.fromEntries(CLICK_TARGETS.map((t) => [t, { clicks: 0, people: 0 }])) as Record<string, { clicks: number; people: number }>;
    for (const r of totals) byTarget[r.target] = { clicks: n(r.clicks), people: n(r.people) };
    const days = new Map<string, Record<string, number>>();
    for (const r of perDay) {
      const d = days.get(r.day) ?? {};
      d[r.target] = n(r.people);
      days.set(r.day, d);
    }
    return {
      period,
      from,
      visitors,
      targets: byTarget,
      // Share of the period's unique visitors who opened the support chat.
      supportConversion: visitors ? Math.round((byTarget.support.people / visitors) * 1000) / 10 : 0,
      perDay: [...days].map(([day, t]) => ({ day, ...Object.fromEntries(CLICK_TARGETS.map((k) => [k, t[k] ?? 0])) })),
      places: places.map((r) => ({ target: r.target, place: r.place, clicks: n(r.clicks), people: n(r.people) })),
      countries: countries.map((r) => ({ country: r.country, people: n(r.people), clicks: n(r.clicks) })),
      sources: sources.map((r) => ({ source: r.source, people: n(r.people), clicks: n(r.clicks) })),
      recent,
    };
  }

  private async prune() {
    await this.repo.delete({ createdAt: LessThan(new Date(Date.now() - KEEP_DAYS * DAY_MS)) }).catch((err) => this.logger.warn(`Old clicks not deleted: ${err.message}`));
  }
}
