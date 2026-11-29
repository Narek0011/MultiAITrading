import { ClientsSettings } from '../settings/settings.types';

export interface ClientLimits {
  signalsPerDay: number;
  cooldownMinutes: number;
  /** True when the value comes from the account, not the defaults. */
  customLimit: boolean;
  customCooldown: boolean;
}

export interface Quota extends ClientLimits {
  usedToday: number;
  left: number;
  /** Null = can analyse now. */
  blocked: 'daily_limit' | 'cooldown' | null;
  nextAvailableAt: Date | null;
}

/** The account's own limits where set, otherwise the defaults. */
export function effectiveLimits(user: { signalsPerDay: number | null; cooldownMinutes: number | null }, defaults: ClientsSettings): ClientLimits {
  return {
    signalsPerDay: Math.max(0, user.signalsPerDay ?? defaults.defaultSignalsPerDay),
    cooldownMinutes: Math.max(0, user.cooldownMinutes ?? defaults.defaultCooldownMinutes),
    customLimit: user.signalsPerDay != null,
    customCooldown: user.cooldownMinutes != null,
  };
}

const nextUtcMidnight = (now: number) => {
  const d = new Date(now);
  d.setUTCHours(24, 0, 0, 0);
  return d;
};

/** Whether a client may analyse now: the daily limit counts signals since UTC midnight, the cooldown runs from the last one. */
export function computeQuota(limits: ClientLimits, usedToday: number, lastAnalysisAt: Date | null, now = Date.now()): Quota {
  const left = Math.max(0, limits.signalsPerDay - usedToday);
  if (left === 0) return { ...limits, usedToday, left, blocked: 'daily_limit', nextAvailableAt: nextUtcMidnight(now) };
  const readyAt = lastAnalysisAt ? lastAnalysisAt.getTime() + limits.cooldownMinutes * 60_000 : 0;
  if (readyAt > now) return { ...limits, usedToday, left, blocked: 'cooldown', nextAvailableAt: new Date(readyAt) };
  return { ...limits, usedToday, left, blocked: null, nextAvailableAt: null };
}
