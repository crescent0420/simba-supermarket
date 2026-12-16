import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Put } from '@nestjs/common';
import { Me, type CurrentUser } from '../auth/current-user.js';
import { RequirePermission } from '../auth/require-permission.js';
import { CartService } from './cart.service.js';

// Cart and wishlist belong to the logged-in buyer (scope "own"): the user id comes from the token.
@Controller()
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get('cart')
  @RequirePermission('cart.manage')
  getCart(@Me() me: CurrentUser) {
    return this.cart.getCart(me.id);
  }

  @Post('cart/items')
  @HttpCode(200)
  @RequirePermission('cart.manage')
  addItem(@Me() me: CurrentUser, @Body() body: { productId: number; quantity: number }) {
    return this.cart.addItem(me.id, body.productId, body.quantity);
  }

  @Patch('cart/items/:productId')
  @RequirePermission('cart.manage')
  setQuantity(@Me() me: CurrentUser, @Param('productId', ParseIntPipe) productId: number, @Body() body: { quantity: number }) {
    return this.cart.setQuantity(me.id, productId, body.quantity);
  }

  @Delete('cart/items/:productId')
  @RequirePermission('cart.manage')
  removeItem(@Me() me: CurrentUser, @Param('productId', ParseIntPipe) productId: number) {
    return this.cart.removeItem(me.id, productId);
  }

  @Post('cart/merge')
  @HttpCode(200)
  @RequirePermission('cart.manage')
  merge(@Me() me: CurrentUser, @Body() body: { items: { productId: number; quantity: number }[] }) {
    return this.cart.merge(me.id, body.items);
  }

  @Get('wishlist')
  @RequirePermission('wishlist.manage')
  wishlist(@Me() me: CurrentUser) {
    return this.cart.wishlist(me.id);
  }

  @Put('wishlist/:productId')
  @HttpCode(204)
  @RequirePermission('wishlist.manage')
  async addToWishlist(@Me() me: CurrentUser, @Param('productId', ParseIntPipe) productId: number) {
    await this.cart.addToWishlist(me.id, productId);
  }

  @Delete('wishlist/:productId')
  @HttpCode(204)
  @RequirePermission('wishlist.manage')
  async removeFromWishlist(@Me() me: CurrentUser, @Param('productId', ParseIntPipe) productId: number) {
    await this.cart.removeFromWishlist(me.id, productId);
  }
}
