import { computeIndicators, IndicatorParams } from '../analysis/indicators';
import { Candle } from '../common/types';
import { isInSessions } from '../common/forex';
import { Session } from '../settings/settings.types';
import { lastValue, leanVotes } from './lean';

/** The session each currency trades most in; a pair is "awake" when either side's session is open. */
const CURRENCY_SESSIONS: Record<string, Session[]> = {
  EUR: ['london'],
  GBP: ['london'],
  CHF: ['london'],
  USD: ['newyork'],
  CAD: ['newyork'],
  JPY: ['tokyo'],
  AUD: ['sydney', 'tokyo'],
  NZD: ['sydney'],
};

const awake = (symbol: string, now: Date) => symbol.split('/').some((c) => isInSessions(CURRENCY_SESSIONS[c] ?? [], now) && !!CURRENCY_SESSIONS[c]);

/**
 * Pairs worth a real look for hard analytics: awake pairs first, pairs the client just got last, shuffled within
 * those groups so the answer isn't always the same pair.
 */
export function pickCandidates(symbols: string[], recent: string[], n = 3, now = new Date(), random = Math.random): string[] {
  const rank = (s: string) => (recent.includes(s) ? 2 : 0) + (awake(s, now) ? 0 : 1);
  return symbols
    .map((s) => ({ s, r: rank(s), k: random() }))
    .sort((a, b) => a.r - b.r || a.k - b.k)
    .slice(0, n)
    .map((x) => x.s);
}

/** How clearly a pair is trending now: agreeing votes first, trend strength in ATRs as the tiebreak. */
export function scoreCandles(candles: Candle[], params: IndicatorParams): number {
  const ind = computeIndicators(candles, params);
  const v = leanVotes(ind);
  const agreement = Math.abs(v.trend + v.momentum + v.rsi);
  const fast = lastValue(ind.emaFast);
  const slow = lastValue(ind.emaSlow);
  const atr = lastValue(ind.atr);
  const strength = fast != null && slow != null && atr ? Math.min(5, Math.abs(fast - slow) / atr) : 0;
  return agreement * 10 + strength;
}
