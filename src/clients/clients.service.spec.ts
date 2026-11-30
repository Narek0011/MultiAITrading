import { promises as fs } from 'fs';
import { DEFAULT_SETTINGS } from '../settings/settings.defaults';
import { ClientsService } from './clients.service';

jest.mock('../common/forex', () => ({ ...jest.requireActual('../common/forex'), isMarketClosed: () => false }));

const candles = Array.from({ length: 120 }, (_, i) => ({ time: i * 60_000, open: 1.1 + i * 0.0002, high: 1.1 + i * 0.0002 + 0.0004, low: 1.1 + i * 0.0002 - 0.0004, close: 1.1 + i * 0.0002 }));
const idea = (direction: 'BUY' | 'SELL' | 'NONE', confidence: number) => ({
  pair: 'EUR/USD',
  mode: 'AI',
  timeframe: '15min',
  candles: [{ time: 0, open: 1.1, high: 1.1, low: 1.1, close: 1.1 }],
  indicators: { emaFast: [1.2], emaSlow: [1.1], macdHist: [0.001], rsi: [60], atr: [0.001] },
  idea: { direction, confidence, entry: 1.1, stopLoss: 1.09, takeProfit1: 1.11, takeProfit2: 1.12, reasoning: 'r' },
});

function setup(result: ReturnType<typeof idea> | null, usedToday = 0, leanSignals = false, hardUsed = 0) {
  const users = { update: jest.fn() };
  const signals = { count: jest.fn(async ({ where }: any) => (where.kind === 'hard' ? hardUsed : usedToday)), find: jest.fn(async () => []), create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 1, createdAt: new Date(), ...x })) };
  const settings = { get: (g: string) => ({ ...DEFAULT_SETTINGS, general: { ...DEFAULT_SETTINGS.general, signalStyle: 'forex' }, clients: { ...DEFAULT_SETTINGS.clients, leanSignals } } as any)[g] };
  const analysis = { analyze: jest.fn(async () => result), minConfidence: () => 70 };
  const market = { getCandles: jest.fn(async () => candles) };
  const service = new ClientsService(
    users as any,
    signals as any,
    {} as any,
    settings as any,
    { get: async () => ({ id: 1, symbol: 'EUR/USD', enabled: true }), enabled: async () => [{ symbol: 'EUR/USD' }, { symbol: 'GBP/USD' }] } as any,
    analysis as any,
    { renderPng: () => Buffer.from('png') } as any,
    market as any,
    { add: jest.fn() } as any,
  );
  const user = { id: 5, login: 'john', language: 'ru', signalsPerDay: null, cooldownMinutes: null, lastAnalysisAt: null } as any;
  return { service, user, users, signals, analysis, market };
}

describe('ClientsService.analyze', () => {
  beforeAll(() => {
    jest.spyOn(fs, 'mkdir').mockResolvedValue(undefined);
    jest.spyOn(fs, 'writeFile').mockResolvedValue(undefined);
  });

  it('gives a signal, charges it and starts the cooldown', async () => {
    const { service, user, users, signals, analysis } = setup(idea('BUY', 80));
    const r = await service.analyze(user, 1);
    expect(r.result).toBe('signal');
    expect(signals.save).toHaveBeenCalledTimes(1);
    expect(users.update).toHaveBeenCalledWith(5, { lastAnalysisAt: expect.any(Date) });
    expect(analysis.analyze).toHaveBeenCalledWith('EUR/USD', 'AI', { priority: true, language: 'ru' });
  });

  it('"no clear setup" costs nothing', async () => {
    const { service, user, users, signals } = setup(idea('NONE', 40));
    expect((await service.analyze(user, 1)).result).toBe('none');
    expect(signals.save).not.toHaveBeenCalled();
    expect(users.update).not.toHaveBeenCalled();
  });

  it('a low-confidence idea costs nothing', async () => {
    const { service, user, signals } = setup(idea('SELL', 60));
    expect((await service.analyze(user, 1)).result).toBe('none');
    expect(signals.save).not.toHaveBeenCalled();
  });

  it('with lean signals on, "no clear setup" becomes a charged signal', async () => {
    const { service, user, signals } = setup(idea('NONE', 40), 0, true);
    const r: any = await service.analyze(user, 1);
    expect(r.result).toBe('signal');
    expect(r.signal).toMatchObject({ direction: 'BUY', confidence: 70 });
    expect(signals.save).toHaveBeenCalledTimes(1);
  });

  it('refuses when the daily limit is used up, without analysing', async () => {
    const { service, user, analysis } = setup(idea('BUY', 80), 4);
    await expect(service.analyze(user, 1)).rejects.toMatchObject({ status: 429 });
    expect(analysis.analyze).not.toHaveBeenCalled();
  });

  it('refuses during the cooldown', async () => {
    const { service, user } = setup(idea('BUY', 80), 1);
    user.lastAnalysisAt = new Date(Date.now() - 10 * 60_000);
    await expect(service.analyze(user, 1)).rejects.toMatchObject({ status: 429 });
  });

  it('counts only normal signals towards the normal limit', async () => {
    const { service, user, signals } = setup(idea('BUY', 80), 0, false, 1);
    expect((await service.analyze(user, 1)).result).toBe('signal');
    expect(signals.count).toHaveBeenCalledWith({ where: expect.objectContaining({ kind: 'normal' }) });
  });
});

describe('ClientsService.hardAnalyze', () => {
  beforeAll(() => {
    jest.spyOn(fs, 'mkdir').mockResolvedValue(undefined);
    jest.spyOn(fs, 'writeFile').mockResolvedValue(undefined);
  });

  it('gives a hard signal on a ranked pair without touching the normal cooldown', async () => {
    const { service, user, users, signals, market } = setup(idea('NONE', 30));
    const r: any = await service.hardAnalyze(user);
    expect(r.result).toBe('signal');
    expect(market.getCandles).toHaveBeenCalledTimes(2);
    expect(signals.save).toHaveBeenCalledWith(expect.objectContaining({ kind: 'hard', direction: 'BUY' }));
    expect(users.update).not.toHaveBeenCalled();
  });

  it('is refused once the hard limit is used up', async () => {
    const { service, user, analysis } = setup(idea('BUY', 80), 0, false, 1);
    await expect(service.hardAnalyze(user)).rejects.toMatchObject({ status: 429 });
    expect(analysis.analyze).not.toHaveBeenCalled();
  });

  it('moves on to the next pair when an analysis fails', async () => {
    const { service, user, analysis } = setup(idea('SELL', 80));
    analysis.analyze.mockRejectedValueOnce(new Error('timeout'));
    const r: any = await service.hardAnalyze(user);
    expect(r.result).toBe('signal');
    expect(analysis.analyze).toHaveBeenCalledTimes(2);
  });
});
