import { DEFAULT_SETTINGS } from '../settings/settings.defaults';
import { CLIENT_DICTIONARIES } from './i18n';
import { leanIdea } from './lean';

const risk = DEFAULT_SETTINGS.risk;
const texts = CLIENT_DICTIONARIES.en.lean;
const candles = [{ time: 0, open: 1.1, high: 1.101, low: 1.099, close: 1.1 }];
const none = { direction: 'NONE' as const, confidence: 30, entry: 1.1, stopLoss: 1.1, takeProfit1: 1.1, takeProfit2: 1.1, reasoning: '' };
const ind = (emaFast: number | null, emaSlow: number | null, macd: number | null, rsi: number | null) => ({
  emaFast: [null, emaFast],
  emaSlow: [null, emaSlow],
  macdHist: [null, macd],
  rsi: [null, rsi],
  atr: [null, 0.001],
});
const lean = (indicators: ReturnType<typeof ind>, idea: any = none, expiry = false) => leanIdea('EUR/USD', { idea, candles, indicators }, { risk, expiry, texts });

describe('leanIdea', () => {
  it('3 agreeing votes → 70%, with ATR levels and a written reason', () => {
    const r = lean(ind(1.2, 1.1, 0.0002, 60))!;
    expect(r).toMatchObject({ direction: 'BUY', confidence: 70, entry: 1.1 });
    expect(r.stopLoss).toBeLessThan(1.1);
    expect(r.takeProfit1).toBeGreaterThan(1.1);
    expect(r.reasoning).toBe('Trend is up, momentum is rising, RSI is above 50.');
  });

  it('2 votes → 64%, 1 vote → 60%', () => {
    expect(lean(ind(1.0, 1.1, -0.0002, 60))).toMatchObject({ direction: 'SELL', confidence: 64 });
    expect(lean(ind(1.0, 1.1, null, null))).toMatchObject({ direction: 'SELL', confidence: 60 });
  });

  it('trend breaks a tie', () => {
    expect(lean(ind(1.2, 1.1, -0.0002, 50))).toMatchObject({ direction: 'BUY', confidence: 60 });
  });

  it('nothing leans → null', () => {
    expect(lean(ind(null, null, null, null))).toBeNull();
    expect(lean(ind(1.1, 1.1, 0, 50))).toBeNull();
  });

  it('keeps a low-confidence AI direction, its levels and reasoning, raising the confidence', () => {
    const idea = { direction: 'SELL', confidence: 45, entry: 1.1, stopLoss: 1.102, takeProfit1: 1.098, takeProfit2: 1.096, reasoning: 'Rejected at resistance.' };
    expect(lean(ind(1.2, 1.1, 0.0002, 60), idea)).toEqual({ ...idea, confidence: 60 });
  });

  it('rebuilds invalid levels from ATR', () => {
    const idea = { ...none, direction: 'BUY', confidence: 50, stopLoss: 1.2 };
    const r = lean(ind(1.2, 1.1, 0.0002, 60), idea)!;
    expect(r.stopLoss).toBeLessThan(1.1);
  });

  it('expiry style stays entry-only', () => {
    const r = lean(ind(1.2, 1.1, 0.0002, 60), none, true)!;
    expect([r.stopLoss, r.takeProfit1, r.takeProfit2]).toEqual([1.1, 1.1, 1.1]);
  });
});
