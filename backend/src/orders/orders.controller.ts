import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import type { OrderStatus, PaymentProvider } from '../generated/prisma/client.js';
import { Me, type CurrentUser } from '../auth/current-user.js';
import { RequirePermission } from '../auth/require-permission.js';
import { optionalInt, optionalString } from '../common/query.js';
import { OrdersService, type CheckoutInput, type DepositInput, type QuoteInput } from './orders.service.js';

// The order number in the URL is checked against its pattern by the OpenAPI validator.
@Controller()
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout/quote')
  @HttpCode(200)
  @RequirePermission('order.create')
  quote(@Me() me: CurrentUser, @Body() body: QuoteInput) {
    return this.orders.quote(me, body);
  }

  @Post('orders')
  @RequirePermission('order.create')
  checkout(@Me() me: CurrentUser, @Body() body: CheckoutInput) {
    return this.orders.checkout(me, body);
  }

  @Get('orders')
  @RequirePermission('order.read')
  list(@Me() me: CurrentUser, @Query() query: Record<string, unknown>) {
    return this.orders.list(me, {
      status: optionalString(query.status) as OrderStatus | undefined,
      branchId: optionalInt(query.branchId),
      page: optionalInt(query.page),
      pageSize: optionalInt(query.pageSize),
    });
  }

  @Get('orders/:orderNumber')
  @RequirePermission('order.read')
  get(@Me() me: CurrentUser, @Param('orderNumber') orderNumber: string) {
    return this.orders.get(me, orderNumber);
  }

  @Post('orders/:orderNumber/deposit')
  @HttpCode(200)
  @RequirePermission('order.create')
  payDeposit(@Me() me: CurrentUser, @Param('orderNumber') orderNumber: string, @Body() body: DepositInput) {
    return this.orders.payDeposit(me, orderNumber, body);
  }

  @Post('orders/:orderNumber/cancel')
  @HttpCode(200)
  @RequirePermission('order.cancel')
  cancel(@Me() me: CurrentUser, @Param('orderNumber') orderNumber: string, @Body() body: { note?: string }) {
    return this.orders.cancel(me, orderNumber, body.note);
  }

  @Post('orders/:orderNumber/status')
  @HttpCode(200)
  @RequirePermission('order.updateStatus')
  advance(@Me() me: CurrentUser, @Param('orderNumber') orderNumber: string, @Body() body: { toStatus: OrderStatus; note?: string }) {
    return this.orders.advanceStatus(me, orderNumber, body.toStatus, body.note);
  }

  @Post('orders/:orderNumber/balance')
  @HttpCode(200)
  @RequirePermission('payment.recordBalance')
  recordBalance(@Me() me: CurrentUser, @Param('orderNumber') orderNumber: string, @Body() body: { provider: PaymentProvider }) {
    return this.orders.recordBalance(me, orderNumber, body.provider);
  }

  @Get('dashboard/summary')
  @RequirePermission('dashboard.read')
  dashboard(@Me() me: CurrentUser, @Query() query: Record<string, unknown>) {
    return this.orders.dashboard(me, {
      branchId: optionalInt(query.branchId),
      from: optionalString(query.from),
      to: optionalString(query.to),
    });
  }
}
