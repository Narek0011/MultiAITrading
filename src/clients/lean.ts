import { AnalysisResult } from '../analysis/analysis.service';
import { IndicatorSeries } from '../analysis/indicators';
import { atrLevels, levelsAreValid } from '../analysis/levels';
import { Direction, TradeIdea } from '../common/types';
import { RiskSettings } from '../settings/settings.types';

export interface LeanTexts {
  trendUp: string;
  trendDown: string;
  momentumUp: string;
  momentumDown: string;
  rsiAbove: string;
  rsiBelow: string;
}

const last = (a: (number | null)[]) => {
  for (let i = a.length - 1; i >= 0; i--) if (a[i] != null && Number.isFinite(a[i])) return a[i] as number;
  return null;
};
const sign = (v: number | null) => (v == null || v === 0 ? 0 : v > 0 ? 1 : -1);
const LEAN_CONFIDENCE = [0, 60, 64, 70];

export const lastValue = last;

/** Which way trend (EMA fast vs slow), momentum (MACD histogram) and RSI (vs 50) point: 1 up, -1 down, 0 neither. */
export function leanVotes(indicators: IndicatorSeries) {
  const rsiValue = last(indicators.rsi);
  return {
    trend: sign(subtract(last(indicators.emaFast), last(indicators.emaSlow))),
    momentum: sign(last(indicators.macdHist)),
    rsi: sign(rsiValue == null ? null : rsiValue - 50),
  };
}

/**
 * When the analysis has no clear setup: the direction trend (EMA), momentum (MACD) and RSI lean to, as a full idea.
 * Null only when nothing leans either way (flat market or no data).
 */
export function leanIdea(pair: string, result: Pick<AnalysisResult, 'idea' | 'candles' | 'indicators'>, opts: { risk: RiskSettings; expiry: boolean; texts: LeanTexts }): TradeIdea | null {
  const { idea, candles, indicators } = result;
  const { trend, momentum, rsi } = leanVotes(indicators);
  const votes = [trend, momentum, rsi];

  let dir: 1 | -1;
  if (idea.direction !== 'NONE') dir = idea.direction === 'BUY' ? 1 : -1;
  else {
    const sum = votes.reduce<number>((a, b) => a + b, 0);
    if (sum === 0 && trend === 0) return null;
    dir = sum !== 0 ? (sum > 0 ? 1 : -1) : (trend as 1 | -1);
  }
  const direction: Direction = dir === 1 ? 'BUY' : 'SELL';
  const agreeing = votes.filter((v) => v === dir).length;
  const confidence = Math.max(LEAN_CONFIDENCE[Math.max(1, agreeing)], idea.direction === 'NONE' ? 0 : Math.round(idea.confidence));

  const entry = candles.length ? candles[candles.length - 1].close : idea.entry;
  let levels = { entry, stopLoss: entry, takeProfit1: entry, takeProfit2: entry };
  if (!opts.expiry) {
    const own = { entry: idea.entry, stopLoss: idea.stopLoss, takeProfit1: idea.takeProfit1, takeProfit2: idea.takeProfit2 };
    const atr = last(indicators.atr);
    if (idea.direction === direction && levelsAreValid(direction, own)) levels = own;
    else if (atr) levels = atrLevels(pair, direction, entry, atr, opts.risk);
  }

  const t = opts.texts;
  const reasons = [
    trend === dir ? (dir === 1 ? t.trendUp : t.trendDown) : null,
    momentum === dir ? (dir === 1 ? t.momentumUp : t.momentumDown) : null,
    rsi === dir ? (dir === 1 ? t.rsiAbove : t.rsiBelow) : null,
  ].filter(Boolean);
  const own = idea.reasoning?.trim();
  const reasoning = own && idea.direction === direction ? own : reasons.length ? capitalise(reasons.join(', ')) + '.' : own || '';

  return { direction, confidence, ...levels, reasoning };
}

function subtract(a: number | null, b: number | null) {
  return a == null || b == null ? null : a - b;
}

function capitalise(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
