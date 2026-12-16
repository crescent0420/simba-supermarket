import { Module } from '@nestjs/common';
import { ConfigModule } from './config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ProfileModule } from './profile/profile.module.js';
import { CatalogueModule } from './catalogue/catalogue.module.js';
import { CartModule } from './cart/cart.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { UsersModule } from './users/users.module.js';

// The root module: one feature module per part of the API.
@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, ProfileModule, CatalogueModule, CartModule, OrdersModule, UsersModule],
})
export class AppModule {}
