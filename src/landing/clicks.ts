/** What a landing button opens. */
export const CLICK_TARGETS = ['support', 'bot', 'channel', 'news'] as const;
export type ClickTarget = (typeof CLICK_TARGETS)[number];

/** Which button on the page. */
export const CLICK_PLACES = ['nav', 'hero', 'signals', 'app', 'access', 'plans', 'vip', 'results', 'final', 'footer', 'float'] as const;
export type ClickPlace = (typeof CLICK_PLACES)[number];

/** Ignore a repeat of the same button by the same person within this window (double taps, back-and-forth). */
export const DEDUPE_MS = 10_000;
/** At most this many clicks per IP per hour are stored. */
export const MAX_PER_HOUR = 60;

export interface CleanClick {
  target: ClickTarget;
  place: ClickPlace;
  lang: string | null;
}

/** The click from the page, or null when anything in it is unknown. */
export function cleanClick(body: unknown): CleanClick | null {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const target = String(b.target ?? '') as ClickTarget;
  const place = String(b.place ?? '') as ClickPlace;
  if (!CLICK_TARGETS.includes(target) || !CLICK_PLACES.includes(place)) return null;
  const lang = /^[a-z]{2}$/.test(String(b.lang ?? '')) ? String(b.lang) : null;
  return { target, place, lang };
}

/** In-memory guard: drops repeats within DEDUPE_MS and anything over MAX_PER_HOUR per IP. */
export class ClickGuard {
  private readonly last = new Map<string, number>();
  private readonly hourly = new Map<string, { count: number; first: number }>();

  allow(ip: string, key: string, now = Date.now()): boolean {
    const id = `${ip}|${key}`;
    const prev = this.last.get(id);
    if (prev != null && now - prev < DEDUPE_MS) return false;
    const h = this.hourly.get(ip);
    const fresh = !h || now - h.first >= 3_600_000;
    if (!fresh && h.count >= MAX_PER_HOUR) return false;
    this.hourly.set(ip, fresh ? { count: 1, first: now } : { count: h.count + 1, first: h.first });
    this.last.set(id, now);
    if (this.last.size > 20_000) this.sweep(now);
    return true;
  }

  private sweep(now: number) {
    for (const [k, t] of this.last) if (now - t >= DEDUPE_MS) this.last.delete(k);
    for (const [k, h] of this.hourly) if (now - h.first >= 3_600_000) this.hourly.delete(k);
  }
}
