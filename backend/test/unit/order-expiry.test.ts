// The sweep runs every minute, keeps going if one run fails, and stops when the app shuts down.
import { Logger } from '@nestjs/common';
import { OrderExpiryTask } from '../../src/orders/order-expiry.task.js';
import type { OrdersService } from '../../src/orders/orders.service.js';

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('sweeps once a minute and survives a failed run', async () => {
  const expireUnpaid = jest.fn().mockRejectedValueOnce(new Error('database down')).mockResolvedValue(2);
  const task = new OrderExpiryTask({ expireUnpaid } as unknown as OrdersService);
  task.onApplicationBootstrap();

  await jest.advanceTimersByTimeAsync(59_000);
  expect(expireUnpaid).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(expireUnpaid).toHaveBeenCalledTimes(1);
  expect(Logger.prototype.error).toHaveBeenCalledWith('Unpaid-order sweep failed', expect.stringContaining('database down'));

  await jest.advanceTimersByTimeAsync(60_000);
  expect(expireUnpaid).toHaveBeenCalledTimes(2);
  expect(Logger.prototype.log).toHaveBeenCalledWith('Cancelled 2 unpaid order(s)');

  task.onApplicationShutdown();
  await jest.advanceTimersByTimeAsync(180_000);
  expect(expireUnpaid).toHaveBeenCalledTimes(2);
});
