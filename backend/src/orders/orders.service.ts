import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { OrderStatus, PaymentProvider, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { ApiError } from '../common/api-error.js';
import { paging } from '../common/paging.js';
import { depositFor } from '../common/rwf.js';
import { orderInclude, orderSummaryInclude, orderSummaryView, orderView } from '../common/views.js';
import type { CurrentUser } from '../auth/current-user.js';
import { newOrderNumber } from './order-number.js';
import { priceDelivery } from './delivery-pricing.js';

export interface QuoteInput {
  branchId: number;
  fulfilmentType: 'PICKUP' | 'DELIVERY';
  addressId?: number;
}

export interface CheckoutInput extends QuoteInput {
  slot: string;
  contactName: string;
  contactPhone: string;
  notes?: string;
}

export interface DepositInput {
  provider: 'MTN_MOMO' | 'AIRTEL_MONEY';
  payerPhone: string;
  pin: string;
}

// The order lifecycle. Staff move an order one step at a time, never backwards.
const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PENDING: 'CONFIRMED',
  CONFIRMED: 'PREPARING',
  PREPARING: 'READY',
  READY: 'COMPLETED',
};
const BUYER_CAN_CANCEL: OrderStatus[] = ['PENDING_PAYMENT', 'PENDING'];
const STAFF_CAN_CANCEL: OrderStatus[] = ['PENDING_PAYMENT', 'PENDING', 'CONFIRMED'];

// The simulated mobile-money provider declines this PIN, so the "payment failed" path can be tested.
const DECLINED_PIN = '0000';

const paymentReference = (prefix: string) => `${prefix}-${randomBytes(6).toString('hex').toUpperCase()}`;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Which orders the caller may see, from the scope in the permission matrix:
   * own = the buyer's orders, own-branch = the rep's branch, all = everything (admin).
   */
  private visibleTo(me: CurrentUser): Prisma.OrderWhereInput {
    if (me.scope === 'own') return { userId: me.id };
    if (me.scope === 'own-branch') return { branchId: me.branchId ?? -1 };
    return {};
  }

  /** An order the caller may not see is "not found", so order numbers cannot be probed. */
  private async findVisible(orderNumber: string, me: CurrentUser) {
    const order = await this.prisma.order.findFirst({ where: { orderNumber, ...this.visibleTo(me) } });
    if (!order) throw ApiError.notFound('Order');
    return order;
  }

  private async view(orderId: number) {
    return orderView(await this.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: orderInclude }));
  }

  // ---------------------------------------------------------------- checkout
  /**
   * Prices the buyer's saved cart for a branch and a way of getting it. Used by both the quote
   * (nothing saved) and checkout (same numbers, then saved), so the buyer pays what they were shown.
   */
  private async priceCart(me: CurrentUser, input: QuoteInput) {
    const branch = await this.prisma.branch.findFirst({ where: { id: input.branchId, isActive: true } });
    if (!branch) throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [{ field: 'branchId', message: 'No such open branch' }]);

    const cart = await this.prisma.cart.findUnique({
      where: { userId: me.id },
      include: { items: { include: { product: true }, orderBy: { id: 'asc' } } },
    });
    if (!cart || cart.items.length === 0) throw new ApiError('CONFLICT', 'Your cart is empty');

    // Prices come from the database, never from the client.
    const unavailable = cart.items.filter((line) => !line.product.isActive);
    if (unavailable.length > 0) {
      throw new ApiError('CONFLICT', 'Some products are no longer sold. Remove them from your cart.', {
        productIds: unavailable.map((line) => line.productId),
      });
    }
    const short = cart.items.filter((line) => line.quantity > line.product.stockQty);
    if (short.length > 0) {
      throw new ApiError('OUT_OF_STOCK', 'Some products do not have enough stock', {
        items: short.map((line) => ({ productId: line.productId, available: line.product.stockQty })),
      });
    }
    const lines = cart.items.map((line) => {
      const unitPrice = line.product.discountPrice ?? line.product.price;
      return { productId: line.productId, productName: line.product.name, unitPrice, quantity: line.quantity, lineTotal: unitPrice * line.quantity };
    });
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);

    // Pickup: no fees. Delivery: priced by distance from the branch to the buyer's pin.
    let delivery = { deliveryFee: 0, smallOrderFee: 0, distanceMeters: null as number | null, freeDelivery: false };
    let address: { id: number; text: string } | null = null;
    if (input.fulfilmentType === 'DELIVERY') {
      const saved = input.addressId ? await this.prisma.address.findFirst({ where: { id: input.addressId, userId: me.id } }) : null;
      if (!saved) {
        throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
          { field: 'addressId', message: 'Choose one of your saved addresses for delivery' },
        ]);
      }
      if (saved.latitude === null || saved.longitude === null) {
        throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
          { field: 'addressId', message: 'Drop a pin on the map for this address so the delivery distance can be worked out' },
        ]);
      }
      if (branch.latitude === null || branch.longitude === null) {
        throw new ApiError('CONFLICT', `${branch.name} does not deliver yet. Choose pickup or another branch.`);
      }
      const quote = priceDelivery(
        { latitude: branch.latitude, longitude: branch.longitude },
        { latitude: saved.latitude, longitude: saved.longitude },
        subtotal,
        this.config.delivery,
      );
      if (!quote.ok) {
        throw new ApiError('CONFLICT', `This address is too far from ${branch.name} (more than ${quote.maxKm} km). Choose pickup or a closer branch.`, {
          distanceMeters: quote.distanceMeters,
          maxKm: quote.maxKm,
        });
      }
      delivery = quote;
      let text = [saved.street, saved.sector, saved.district, saved.city].filter(Boolean).join(', ');
      if (saved.instructions) text += ` (${saved.instructions})`;
      address = { id: saved.id, text };
    }

    const total = subtotal + delivery.deliveryFee + delivery.smallOrderFee;
    const depositAmount = depositFor(total, this.config.depositPercent);
    return { branch, cart, lines, address, subtotal, ...delivery, total, depositAmount };
  }

  /** The price breakdown the buyer sees before paying. Nothing is saved. */
  async quote(me: CurrentUser, input: QuoteInput) {
    const p = await this.priceCart(me, input);
    return {
      itemCount: p.lines.reduce((sum, line) => sum + line.quantity, 0),
      subtotal: p.subtotal,
      deliveryFee: p.deliveryFee,
      smallOrderFee: p.smallOrderFee,
      total: p.total,
      depositAmount: p.depositAmount,
      balanceDue: p.total - p.depositAmount,
      distanceMeters: p.distanceMeters,
      freeDelivery: p.freeDelivery,
      freeDeliveryThreshold: this.config.delivery.freeDeliveryThreshold,
    };
  }

  async checkout(me: CurrentUser, input: CheckoutInput) {
    const p = await this.priceCart(me, input);
    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: await this.unusedOrderNumber(tx),
          userId: me.id,
          branchId: p.branch.id,
          addressId: p.address?.id ?? null,
          fulfilmentType: input.fulfilmentType,
          slot: input.slot,
          contactName: input.contactName.trim(),
          contactPhone: input.contactPhone,
          deliveryAddress: p.address?.text ?? null,
          notes: input.notes ?? null,
          subtotal: p.subtotal,
          deliveryFee: p.deliveryFee,
          smallOrderFee: p.smallOrderFee,
          distanceMeters: p.distanceMeters,
          total: p.total,
          depositAmount: p.depositAmount,
          balanceDue: p.total - p.depositAmount,
          items: { create: p.lines },
          statusHistory: { create: { changedById: me.id, fromStatus: null, toStatus: 'PENDING_PAYMENT' } },
        },
      });
      await tx.cartItem.deleteMany({ where: { cartId: p.cart.id } });
      return created;
    });
    return this.view(order.id);
  }

  private async unusedOrderNumber(tx: Prisma.TransactionClient) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = newOrderNumber();
      if (!(await tx.order.findUnique({ where: { orderNumber: candidate } }))) return candidate;
    }
    throw new ApiError('INTERNAL_ERROR', 'Could not create an order number');
  }

  // ---------------------------------------------------------------- deposit
  /**
   * Simulated mobile money. On success, in ONE transaction: stock goes down, the payment is
   * recorded and the order moves to PENDING. If any product ran out meanwhile, nothing changes.
   */
  async payDeposit(me: CurrentUser, orderNumber: string, input: DepositInput) {
    const order = await this.findVisible(orderNumber, me);
    if (order.status !== 'PENDING_PAYMENT') {
      throw new ApiError('INVALID_TRANSITION', `The deposit cannot be paid while the order is ${order.status}`);
    }
    if (this.isExpired(order.createdAt)) {
      // The sweep may not have run yet; the rule is the same either way.
      await this.expire(order);
      throw new ApiError(
        'INVALID_TRANSITION',
        `This order expired because the deposit was not paid within ${this.config.paymentWindowMinutes} minutes. Please order again.`,
      );
    }

    if (input.pin === DECLINED_PIN) {
      // The failed attempt is recorded (without the PIN) so the buyer and staff can see it.
      await this.prisma.payment.create({
        data: {
          orderId: order.id,
          kind: 'DEPOSIT',
          provider: input.provider,
          status: 'FAILED',
          amount: order.depositAmount,
          reference: paymentReference('DEP'),
          payerPhone: input.payerPhone,
          failureReason: 'Declined by the mobile money provider',
        },
      });
      throw new ApiError('PAYMENT_DECLINED', 'The payment was declined. Check your balance and PIN, then try again.');
    }

    await this.prisma.$transaction(async (tx) => {
      // Only one request can move the order out of PENDING_PAYMENT, even if two arrive at once.
      const moved = await tx.order.updateMany({ where: { id: order.id, status: 'PENDING_PAYMENT' }, data: { status: 'PENDING' } });
      if (moved.count !== 1) throw new ApiError('INVALID_TRANSITION', 'The deposit was already paid');

      const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
      for (const item of items) {
        if (item.productId === null) continue;
        // "Decrease only if enough is left": the check and the change happen in one SQL statement.
        const taken = await tx.product.updateMany({
          where: { id: item.productId, stockQty: { gte: item.quantity } },
          data: { stockQty: { decrement: item.quantity } },
        });
        if (taken.count !== 1) {
          throw new ApiError('OUT_OF_STOCK', `${item.productName} sold out before the deposit was paid`, { productId: item.productId });
        }
      }
      await tx.payment.create({
        data: {
          orderId: order.id,
          kind: 'DEPOSIT',
          provider: input.provider,
          status: 'SUCCESS',
          amount: order.depositAmount,
          reference: paymentReference('DEP'),
          payerPhone: input.payerPhone,
          paidAt: new Date(),
        },
      });
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, changedById: me.id, fromStatus: 'PENDING_PAYMENT', toStatus: 'PENDING', note: 'Deposit paid' },
      });
    });
    return this.view(order.id);
  }

  // ---------------------------------------------------------------- expiry
  /**
   * Unpaid orders do not hold stock, but left forever they clutter the buyer's list and the staff
   * queue. Orders still PENDING_PAYMENT after the payment window are cancelled.
   * Runs every minute (OrderExpiryTask) and also when someone tries to pay late.
   * Returns how many orders were cancelled.
   */
  async expireUnpaid(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - this.config.paymentWindowMinutes * 60_000);
    const stale = await this.prisma.order.findMany({
      where: { status: 'PENDING_PAYMENT', createdAt: { lt: cutoff } },
      select: { id: true, userId: true },
      take: 500,
    });
    let cancelled = 0;
    for (const order of stale) if (await this.expire(order)) cancelled += 1;
    return cancelled;
  }

  private isExpired(createdAt: Date, now = new Date()) {
    return now.getTime() - createdAt.getTime() > this.config.paymentWindowMinutes * 60_000;
  }

  /** Cancels one unpaid order. Safe if a payment or another sweep got there first (then it does nothing). */
  private async expire(order: { id: number; userId: number }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({ where: { id: order.id, status: 'PENDING_PAYMENT' }, data: { status: 'CANCELLED' } });
      if (moved.count !== 1) return false;
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          // There is no "system" user, so the change is recorded against the buyer, with a note saying it was automatic.
          changedById: order.userId,
          fromStatus: 'PENDING_PAYMENT',
          toStatus: 'CANCELLED',
          note: `Deposit not paid within ${this.config.paymentWindowMinutes} minutes (automatic)`,
        },
      });
      return true;
    });
  }

  // ---------------------------------------------------------------- reading
  async list(me: CurrentUser, query: { status?: OrderStatus; branchId?: number; page?: number; pageSize?: number }) {
    const { page, pageSize, skip, take } = paging(query);
    const where: Prisma.OrderWhereInput = {
      ...this.visibleTo(me),
      ...(query.status && { status: query.status }),
      // Only admins may filter by branch; for others the parameter is ignored.
      ...(me.scope === 'all' && query.branchId !== undefined && { branchId: query.branchId }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({ where, include: orderSummaryInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take }),
      this.prisma.order.count({ where }),
    ]);
    return { items: rows.map(orderSummaryView), page, pageSize, total };
  }

  async get(me: CurrentUser, orderNumber: string) {
    const order = await this.findVisible(orderNumber, me);
    return this.view(order.id);
  }

  // ---------------------------------------------------------------- cancel
  /** Buyers may cancel before the shop confirms; staff until it is being prepared. Paid stock is returned. */
  async cancel(me: CurrentUser, orderNumber: string, note?: string) {
    const order = await this.findVisible(orderNumber, me);
    const allowed = me.role === 'BUYER' ? BUYER_CAN_CANCEL : STAFF_CAN_CANCEL;
    if (!allowed.includes(order.status)) {
      throw new ApiError('INVALID_TRANSITION', `An order that is ${order.status} cannot be cancelled${me.role === 'BUYER' ? ' by the buyer' : ''}`);
    }
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: 'CANCELLED' } });
      if (moved.count !== 1) throw new ApiError('INVALID_TRANSITION', 'The order changed meanwhile. Reload and try again.');
      // Stock was only taken when the deposit was paid (PENDING onwards).
      if (order.status !== 'PENDING_PAYMENT') {
        const items = await tx.orderItem.findMany({ where: { orderId: order.id, productId: { not: null } } });
        for (const item of items) {
          await tx.product.update({ where: { id: item.productId! }, data: { stockQty: { increment: item.quantity } } });
        }
      }
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, changedById: me.id, fromStatus: order.status, toStatus: 'CANCELLED', note: note ?? null },
      });
    });
    return this.view(order.id);
  }

  // ---------------------------------------------------------------- staff
  async advanceStatus(me: CurrentUser, orderNumber: string, toStatus: OrderStatus, note?: string) {
    const order = await this.findVisible(orderNumber, me);
    const next = NEXT_STATUS[order.status];
    if (next !== toStatus) {
      throw new ApiError('INVALID_TRANSITION', next ? `The next status is ${next}, not ${toStatus}` : `An order that is ${order.status} cannot move on`, {
        from: order.status,
        allowed: next ?? null,
      });
    }
    if (toStatus === 'COMPLETED' && order.balanceDue > 0 && !(await this.balancePaid(order.id))) {
      throw new ApiError('INVALID_TRANSITION', 'Record the balance payment before completing the order');
    }
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: toStatus } });
      if (moved.count !== 1) throw new ApiError('INVALID_TRANSITION', 'The order changed meanwhile. Reload and try again.');
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, changedById: me.id, fromStatus: order.status, toStatus, note: note ?? null },
      });
    });
    return this.view(order.id);
  }

  /** The rest of the money is paid when the buyer collects or receives the order. */
  async recordBalance(me: CurrentUser, orderNumber: string, provider: PaymentProvider) {
    const order = await this.findVisible(orderNumber, me);
    if (order.status !== 'READY') throw new ApiError('INVALID_TRANSITION', 'The balance is recorded when the order is READY');
    if (order.balanceDue === 0) throw new ApiError('CONFLICT', 'Nothing is left to pay on this order');
    if (await this.balancePaid(order.id)) throw new ApiError('CONFLICT', 'The balance was already recorded');
    await this.prisma.payment.create({
      data: {
        orderId: order.id,
        kind: 'BALANCE',
        provider,
        status: 'SUCCESS',
        amount: order.balanceDue,
        reference: paymentReference('BAL'),
        paidAt: new Date(),
      },
    });
    return this.view(order.id);
  }

  private async balancePaid(orderId: number) {
    return (await this.prisma.payment.count({ where: { orderId, kind: 'BALANCE', status: 'SUCCESS' } })) > 0;
  }

  // ---------------------------------------------------------------- dashboard
  async dashboard(me: CurrentUser, query: { branchId?: number; from?: string; to?: string }) {
    const branchId = me.scope === 'own-branch' ? me.branchId : (query.branchId ?? null);
    const createdAt: Prisma.DateTimeFilter = {};
    // Dates are whole days in Kigali time (UTC+2); `to` includes that whole day.
    if (query.from) createdAt.gte = new Date(`${query.from}T00:00:00+02:00`);
    if (query.to) createdAt.lt = new Date(new Date(`${query.to}T00:00:00+02:00`).getTime() + 86_400_000);
    const where: Prisma.OrderWhereInput = {
      ...(branchId !== null && { branchId }),
      ...((query.from || query.to) && { createdAt }),
    };

    const [byStatus, completed, deposits] = await this.prisma.$transaction([
      this.prisma.order.groupBy({ by: ['status'], where, _count: { _all: true }, orderBy: { status: 'asc' } }),
      this.prisma.order.aggregate({ where: { ...where, status: 'COMPLETED' }, _sum: { total: true } }),
      this.prisma.payment.aggregate({ where: { kind: 'DEPOSIT', status: 'SUCCESS', order: where }, _sum: { amount: true } }),
    ]);
    const countsByStatus: Record<string, number> = {};
    for (const row of byStatus) {
      countsByStatus[row.status] = (row._count as { _all: number })._all;
    }
    return {
      branchId,
      countsByStatus,
      orderCount: Object.values(countsByStatus).reduce((a, b) => a + b, 0),
      completedSales: completed._sum.total ?? 0,
      depositsCollected: deposits._sum.amount ?? 0,
    };
  }
}
