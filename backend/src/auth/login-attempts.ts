import { ApiError } from '../common/api-error.js';

/**
 * Slows down password guessing: after `maxFailures` wrong passwords for one phone number,
 * that number cannot log in for `lockMinutes` (even with the right password). A successful
 * login clears the count.
 *
 * Counted per phone number, not per IP address: the website logs in through its own server
 * (the /session routes), so every login reaches the API from the same address.
 *
 * Kept in memory, which is right for one API server. With several servers, move this to a
 * shared store such as Redis or a database table.
 */
export class LoginAttempts {
  private readonly failures = new Map<string, { count: number; since: number }>();

  constructor(
    private readonly maxFailures: number,
    private readonly lockMinutes: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Throws 429 RATE_LIMITED while the phone number is locked. */
  check(phone: string) {
    const entry = this.current(phone);
    if (entry && entry.count >= this.maxFailures) {
      const minutesLeft = Math.ceil((entry.since + this.windowMs() - this.now()) / 60_000);
      const unit = minutesLeft === 1 ? 'minute' : 'minutes';
      throw new ApiError('RATE_LIMITED', `Too many wrong passwords. Try again in ${minutesLeft} ${unit}.`);
    }
  }

  recordFailure(phone: string) {
    const entry = this.current(phone);
    this.failures.set(phone, entry ? { count: entry.count + 1, since: entry.since } : { count: 1, since: this.now() });
    if (this.failures.size > 10_000) this.forgetExpired(); // keeps memory bounded
  }

  recordSuccess(phone: string) {
    this.failures.delete(phone);
  }

  private windowMs() {
    return this.lockMinutes * 60_000;
  }

  /** The entry for this phone, if its window has not ended yet. */
  private current(phone: string) {
    const entry = this.failures.get(phone);
    if (entry && this.now() - entry.since >= this.windowMs()) {
      this.failures.delete(phone);
      return undefined;
    }
    return entry;
  }

  private forgetExpired() {
    for (const phone of [...this.failures.keys()]) this.current(phone);
  }
}
