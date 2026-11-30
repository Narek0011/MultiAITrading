import { promises as fs } from 'fs';
import { DEFAULT_SETTINGS } from '../settings/settings.defaults';
import { ClientsService } from './clients.service';

jest.mock('../common/forex', () => ({ ...jest.requireActual('../common/forex'), isMarketClosed: () => false }));

const idea = (direction: 'BUY' | 'SELL' | 'NONE', confidence: number) => ({
  pair: 'EUR/USD',
  mode: 'AI',
  timeframe: '15min',
  candles: [{ time: 0, open: 1.1, high: 1.1, low: 1.1, close: 1.1 }],
  indicators: { emaFast: [1.2], emaSlow: [1.1], macdHist: [0.001], rsi: [60], atr: [0.001] },
  idea: { direction, confidence, entry: 1.1, stopLoss: 1.09, takeProfit1: 1.11, takeProfit2: 1.12, reasoning: 'r' },
});

function setup(result: ReturnType<typeof idea>, usedToday = 0, leanSignals = false) {
  const users = { update: jest.fn() };
  const signals = { count: jest.fn(async () => usedToday), create: jest.fn((x) => x), save: jest.fn(async (x) => ({ id: 1, createdAt: new Date(), ...x })) };
  const settings = { get: (g: string) => ({ ...DEFAULT_SETTINGS, general: { ...DEFAULT_SETTINGS.general, signalStyle: 'forex' }, clients: { ...DEFAULT_SETTINGS.clients, leanSignals } } as any)[g] };
  const analysis = { analyze: jest.fn(async () => result), minConfidence: () => 70 };
  const service = new ClientsService(
    users as any,
    signals as any,
    {} as any,
    settings as any,
    { get: async () => ({ id: 1, symbol: 'EUR/USD', enabled: true }) } as any,
    analysis as any,
    { renderPng: () => Buffer.from('png') } as any,
    {} as any,
    { add: jest.fn() } as any,
  );
  const user = { id: 5, login: 'john', language: 'ru', signalsPerDay: null, cooldownMinutes: null, lastAnalysisAt: null } as any;
  return { service, user, users, signals, analysis };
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
});
