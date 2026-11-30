import { ClientsSettings } from '../settings/settings.types';

export interface ClientLimits {
  signalsPerDay: number;
  cooldownMinutes: number;
  hardPerDay: number;
  /** True when the value comes from the account, not the defaults. */
  customLimit: boolean;
  customCooldown: boolean;
  customHard: boolean;
}

export interface HardQuota {
  hardPerDay: number;
  customHard: boolean;
  usedToday: number;
  left: number;
  blocked: 'daily_limit' | null;
  nextAvailableAt: Date | null;
}

export interface Quota extends ClientLimits {
  usedToday: number;
  left: number;
  /** Null = can analyse now. */
  blocked: 'daily_limit' | 'cooldown' | null;
  nextAvailableAt: Date | null;
}

/** The account's own limits where set, otherwise the defaults. */
export function effectiveLimits(
  user: { signalsPerDay: number | null; cooldownMinutes: number | null; hardPerDay?: number | null },
  defaults: ClientsSettings,
): ClientLimits {
  return {
    signalsPerDay: Math.max(0, user.signalsPerDay ?? defaults.defaultSignalsPerDay),
    cooldownMinutes: Math.max(0, user.cooldownMinutes ?? defaults.defaultCooldownMinutes),
    hardPerDay: Math.max(0, user.hardPerDay ?? defaults.defaultHardPerDay),
    customLimit: user.signalsPerDay != null,
    customCooldown: user.cooldownMinutes != null,
    customHard: user.hardPerDay != null,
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

/** Hard analytics: its own daily count, no cooldown. */
export function hardQuota(limits: ClientLimits, usedToday: number, now = Date.now()): HardQuota {
  const left = Math.max(0, limits.hardPerDay - usedToday);
  return {
    hardPerDay: limits.hardPerDay,
    customHard: limits.customHard,
    usedToday,
    left,
    blocked: left === 0 ? 'daily_limit' : null,
    nextAvailableAt: left === 0 ? nextUtcMidnight(now) : null,
  };
}
