import { pickCandidates, scoreCandles } from './rank';

const params = { emaFast: 9, emaSlow: 21, rsiPeriod: 14, macdFast: 12, macdSlow: 26, macdSignal: 9, atrPeriod: 14 } as any;
const series = (step: number, wobble = 0) =>
  Array.from({ length: 120 }, (_, i) => {
    const close = 1.1 + i * step + (i % 2 ? wobble : -wobble);
    return { time: i * 60_000, open: close - step, high: close + 0.0004, low: close - 0.0004, close };
  });

describe('pickCandidates', () => {
  // Monday 10:00 UTC: London open, New York and Tokyo closed.
  const now = new Date('2026-11-30T10:00:00Z');
  const fixed = () => 0.5;

  it('returns n pairs, awake ones first and the pairs the client just got last', () => {
    const all = pickCandidates(['EUR/USD', 'AUD/JPY', 'GBP/USD', 'USD/CAD'], ['EUR/USD'], 4, now, fixed);
    expect(all[0]).toBe('GBP/USD');
    expect(all[3]).toBe('EUR/USD');
    expect(pickCandidates(['EUR/USD', 'AUD/JPY', 'GBP/USD', 'USD/CAD'], ['EUR/USD'], 2, now, fixed)).toHaveLength(2);
  });

  it('never returns more than there are pairs', () => {
    expect(pickCandidates(['EUR/USD'], [], 3, now, fixed)).toEqual(['EUR/USD']);
  });
});

describe('scoreCandles', () => {
  it('a clean trend scores above a choppy flat market', () => {
    expect(scoreCandles(series(0.0002), params)).toBeGreaterThan(scoreCandles(series(0, 0.0003), params));
  });
});
