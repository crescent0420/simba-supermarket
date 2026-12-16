import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import { productInclude, productView } from '../common/views.js';

const MAX_QUANTITY = 99;

/**
 * The buyer's saved cart. Prices are never stored in the cart: every read uses today's
 * price from the products table, so the total the buyer sees is always current.
 */
@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: number, skipped?: number[]) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: { items: { include: { product: { include: productInclude } }, orderBy: { id: 'asc' } } },
    });
    const items = (cart?.items ?? []).map((line) => {
      const product = productView(line.product);
      return { product, quantity: line.quantity, lineTotal: product.currentPrice * line.quantity };
    });
    return {
      items,
      itemCount: items.reduce((sum, line) => sum + line.quantity, 0),
      subtotal: items.reduce((sum, line) => sum + line.lineTotal, 0),
      ...(skipped && { skipped }),
    };
  }

  /** Adds to the quantity if the product is already in the cart. */
  async addItem(userId: number, productId: number, quantity: number) {
    const product = await this.activeProduct(productId);
    const cartId = await this.cartIdFor(userId);
    const existing = await this.prisma.cartItem.findUnique({ where: { cartId_productId: { cartId, productId } } });
    const newQuantity = (existing?.quantity ?? 0) + quantity;
    this.checkQuantity(newQuantity, product.stockQty);
    await this.prisma.cartItem.upsert({
      where: { cartId_productId: { cartId, productId } },
      create: { cartId, productId, quantity: newQuantity },
      update: { quantity: newQuantity },
    });
    return this.getCart(userId);
  }

  async setQuantity(userId: number, productId: number, quantity: number) {
    const line = await this.prisma.cartItem.findFirst({ where: { productId, cart: { userId } }, include: { product: true } });
    if (!line) throw ApiError.notFound('Cart item');
    this.checkQuantity(quantity, line.product.stockQty);
    await this.prisma.cartItem.update({ where: { id: line.id }, data: { quantity } });
    return this.getCart(userId);
  }

  async removeItem(userId: number, productId: number) {
    const { count } = await this.prisma.cartItem.deleteMany({ where: { productId, cart: { userId } } });
    if (count === 0) throw ApiError.notFound('Cart item');
    return this.getCart(userId);
  }

  /**
   * After login, the guest's browser cart is added to the saved cart. Products that are
   * unknown, switched off or sold out are skipped (and listed), and quantities are capped
   * at the stock and at 99, so a merge never fails halfway.
   */
  async merge(userId: number, items: { productId: number; quantity: number }[]) {
    const cartId = await this.cartIdFor(userId);
    const skipped: number[] = [];
    for (const item of items) {
      const product = await this.prisma.product.findUnique({ where: { id: item.productId } });
      if (!product || !product.isActive || product.stockQty === 0) {
        skipped.push(item.productId);
        continue;
      }
      const existing = await this.prisma.cartItem.findUnique({ where: { cartId_productId: { cartId, productId: product.id } } });
      const quantity = Math.min((existing?.quantity ?? 0) + item.quantity, product.stockQty, MAX_QUANTITY);
      await this.prisma.cartItem.upsert({
        where: { cartId_productId: { cartId, productId: product.id } },
        create: { cartId, productId: product.id, quantity },
        update: { quantity },
      });
    }
    return this.getCart(userId, skipped);
  }

  // ---------------------------------------------------------------- wishlist
  async wishlist(userId: number) {
    const rows = await this.prisma.wishlistItem.findMany({
      where: { userId, product: { isActive: true } },
      include: { product: { include: productInclude } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => productView(row.product));
  }

  /** Saving twice is harmless (upsert). */
  async addToWishlist(userId: number, productId: number) {
    await this.activeProduct(productId);
    await this.prisma.wishlistItem.upsert({
      where: { userId_productId: { userId, productId } },
      create: { userId, productId },
      update: {},
    });
  }

  async removeFromWishlist(userId: number, productId: number) {
    await this.prisma.wishlistItem.deleteMany({ where: { userId, productId } });
  }

  // ---------------------------------------------------------------- helpers
  private async activeProduct(productId: number) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product || !product.isActive) throw ApiError.notFound('Product');
    return product;
  }

  /** Every buyer has at most one cart; it is created the first time it is needed. */
  private async cartIdFor(userId: number) {
    const cart = await this.prisma.cart.upsert({ where: { userId }, create: { userId }, update: {} });
    return cart.id;
  }

  private checkQuantity(quantity: number, stockQty: number) {
    if (quantity > MAX_QUANTITY) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
        { field: 'quantity', message: `At most ${MAX_QUANTITY} of one product` },
      ]);
    }
    if (quantity > stockQty) {
      throw new ApiError('OUT_OF_STOCK', `Only ${stockQty} left in stock`, { available: stockQty });
    }
  }
}
