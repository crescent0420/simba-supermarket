import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { OrdersService } from './orders.service.js';

const EVERY_MINUTE = 60_000;

/**
 * Once a minute, cancels orders whose deposit was not paid in time (see OrdersService.expireUnpaid).
 * A plain timer is enough for one server. With several servers each would sweep, which is still
 * safe: cancelling checks the status in the same statement, so an order is only cancelled once.
 */
@Injectable()
export class OrderExpiryTask implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OrderExpiryTask.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly orders: OrdersService) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.sweep(), EVERY_MINUTE);
    this.timer.unref(); // never keeps the process (or a test run) alive on its own
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep() {
    try {
      const cancelled = await this.orders.expireUnpaid();
      if (cancelled > 0) this.logger.log(`Cancelled ${cancelled} unpaid order(s)`);
    } catch (error) {
      this.logger.error('Unpaid-order sweep failed', error instanceof Error ? error.stack : String(error));
    }
  }
}
