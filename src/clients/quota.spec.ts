import { DEFAULT_SETTINGS } from '../settings/settings.defaults';
import { computeQuota, effectiveLimits, hardQuota } from './quota';

const defaults = { ...DEFAULT_SETTINGS.clients, defaultSignalsPerDay: 4, defaultCooldownMinutes: 180, defaultHardPerDay: 1 };
const NOW = Date.parse('2026-11-29T10:00:00Z');

describe('effectiveLimits', () => {
  it('uses the defaults when the account has no own values', () => {
    expect(effectiveLimits({ signalsPerDay: null, cooldownMinutes: null }, defaults)).toEqual({
      signalsPerDay: 4,
      cooldownMinutes: 180,
      hardPerDay: 1,
      customLimit: false,
      customCooldown: false,
      customHard: false,
    });
  });

  it('prefers the account values, including 0', () => {
    expect(effectiveLimits({ signalsPerDay: 10, cooldownMinutes: 0, hardPerDay: 3 }, defaults)).toEqual({
      signalsPerDay: 10,
      cooldownMinutes: 0,
      hardPerDay: 3,
      customLimit: true,
      customCooldown: true,
      customHard: true,
    });
  });
});

describe('computeQuota', () => {
  const limits = effectiveLimits({ signalsPerDay: null, cooldownMinutes: null }, defaults);

  it('is open for a fresh account', () => {
    const q = computeQuota(limits, 0, null, NOW);
    expect(q).toMatchObject({ usedToday: 0, left: 4, blocked: null, nextAvailableAt: null });
  });

  it('blocks during the cooldown and says when it ends', () => {
    const last = new Date(NOW - 60 * 60_000);
    const q = computeQuota(limits, 1, last, NOW);
    expect(q.blocked).toBe('cooldown');
    expect(q.nextAvailableAt!.toISOString()).toBe('2026-11-29T12:00:00.000Z');
    expect(q.left).toBe(3);
  });

  it('opens again once the cooldown has passed', () => {
    const q = computeQuota(limits, 1, new Date(NOW - 181 * 60_000), NOW);
    expect(q.blocked).toBeNull();
  });

  it('blocks until the next UTC midnight when the daily limit is used up', () => {
    const q = computeQuota(limits, 4, new Date(NOW - 600 * 60_000), NOW);
    expect(q.blocked).toBe('daily_limit');
    expect(q.nextAvailableAt!.toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });

  it('a zero cooldown never blocks', () => {
    const q = computeQuota({ ...limits, cooldownMinutes: 0 }, 1, new Date(NOW), NOW);
    expect(q.blocked).toBeNull();
  });
});

describe('hardQuota', () => {
  const limits = effectiveLimits({ signalsPerDay: null, cooldownMinutes: null }, defaults);

  it('1 per day by default, no cooldown', () => {
    expect(hardQuota(limits, 0, NOW)).toMatchObject({ hardPerDay: 1, left: 1, blocked: null, nextAvailableAt: null });
  });

  it('blocked until the next UTC midnight once used', () => {
    const q = hardQuota(limits, 1, NOW);
    expect(q.blocked).toBe('daily_limit');
    expect(q.nextAvailableAt!.toISOString()).toBe('2026-11-30T00:00:00.000Z');
  });
});
