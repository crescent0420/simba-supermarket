// The lock uses a fake clock here, so we can jump 15 minutes ahead without waiting.
import { ApiError } from '../../src/common/api-error.js';
import { LoginAttempts } from '../../src/auth/login-attempts.js';

const MINUTE = 60_000;

function setup(maxFailures = 3, lockMinutes = 15) {
  let time = 1_000_000;
  const attempts = new LoginAttempts(maxFailures, lockMinutes, () => time);
  return { attempts, advance: (ms: number) => (time += ms) };
}

function lockMessage(attempts: LoginAttempts, phone: string): string | undefined {
  try {
    attempts.check(phone);
    return undefined;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('RATE_LIMITED');
    return (error as ApiError).message;
  }
}

test('allows logins until the limit of wrong passwords is reached', () => {
  const { attempts } = setup();
  attempts.recordFailure('0788000001');
  attempts.recordFailure('0788000001');
  expect(lockMessage(attempts, '0788000001')).toBeUndefined();
  attempts.recordFailure('0788000001');
  expect(lockMessage(attempts, '0788000001')).toBe('Too many wrong passwords. Try again in 15 minutes.');
});

test('says how many minutes are left, and unlocks when the window ends', () => {
  const { attempts, advance } = setup();
  for (let i = 0; i < 3; i++) attempts.recordFailure('0788000001');
  advance(10 * MINUTE + 1);
  expect(lockMessage(attempts, '0788000001')).toMatch(/Try again in 5 minutes/);
  advance(4 * MINUTE);
  expect(lockMessage(attempts, '0788000001')).toMatch(/Try again in 1 minute\.$/);
  advance(MINUTE);
  expect(lockMessage(attempts, '0788000001')).toBeUndefined();
});

test('old failures stop counting once their window has ended', () => {
  const { attempts, advance } = setup();
  attempts.recordFailure('0788000001');
  attempts.recordFailure('0788000001');
  advance(15 * MINUTE);
  attempts.recordFailure('0788000001'); // a new window starts with 1 failure
  expect(lockMessage(attempts, '0788000001')).toBeUndefined();
});

test('a success clears the count, and each phone number is counted on its own', () => {
  const { attempts } = setup();
  for (let i = 0; i < 3; i++) attempts.recordFailure('0788000001');
  expect(lockMessage(attempts, '0788000002')).toBeUndefined();
  attempts.recordSuccess('0788000001');
  expect(lockMessage(attempts, '0788000001')).toBeUndefined();
});

test('forgets expired numbers when the list gets very long (memory stays bounded)', () => {
  const { attempts, advance } = setup(1, 1);
  for (let i = 0; i < 10_000; i++) attempts.recordFailure(`old-${i}`);
  advance(MINUTE);
  attempts.recordFailure('new'); // pushes the list past 10,000 and clears the expired ones
  const size = (attempts as unknown as { failures: Map<string, unknown> }).failures.size;
  expect(size).toBe(1);
});
