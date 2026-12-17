import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { OrderExpiryTask } from './order-expiry.task.js';

@Module({ controllers: [OrdersController], providers: [OrdersService, OrderExpiryTask] })
export class OrdersModule {}
