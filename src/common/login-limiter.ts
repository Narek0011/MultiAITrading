const MAX_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60_000;

/** Per-IP brute-force guard for login forms: 8 wrong passwords per 15 minutes. */
export class LoginLimiter {
  private readonly attempts = new Map<string, { count: number; first: number }>();

  /** Throws when the IP is locked out. */
  check(ip: string, now = Date.now()) {
    const a = this.attempts.get(ip);
    if (a && now - a.first < WINDOW_MS && a.count >= MAX_ATTEMPTS) throw new Error('Too many attempts. Try again in 15 minutes.');
  }

  fail(ip: string, now = Date.now()) {
    const a = this.attempts.get(ip);
    const fresh = !a || now - a.first >= WINDOW_MS;
    this.attempts.set(ip, fresh ? { count: 1, first: now } : { count: a.count + 1, first: a.first });
  }

  reset(ip: string) {
    this.attempts.delete(ip);
  }
}
