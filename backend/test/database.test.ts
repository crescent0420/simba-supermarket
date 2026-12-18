// Database tests for Step 2. Each test proves one rule from docs/plans/2026-12-16-step-2-database.md.
// Run with `npm run test:db`, which migrates and seeds the TEST database first.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { config } from 'dotenv';
import { createPrismaClient } from '../src/db.js';
import { hashPassword } from '../src/common/password.js';
import { FulfilmentType, OrderStatus, PaymentKind, PaymentProvider, Role } from '../src/generated/prisma/client.js';

config({ path: process.env.ENV_FILE ?? '.env.test', quiet: true });
if (!process.env.DATABASE_URL?.includes('test')) {
  throw new Error('Refusing to run: DATABASE_URL does not look like a test database.');
}

const prisma = createPrismaClient();
let phoneCounter = 0;
const uniquePhone = () => `0789${String(Date.now()).slice(-4)}${String(phoneCounter++).padStart(2, '0')}`;

// Fails the test unless the promise is rejected with an error whose text matches `pattern`.
async function expectDbError(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: unknown) => {
    const text = `${(error as { code?: string }).code ?? ''} ${String(error)} ${JSON.stringify((error as { meta?: unknown }).meta ?? {})}`;
    assert.match(text, pattern);
    return true;
  });
}

async function makeBuyer() {
  return prisma.user.create({
    data: { phone: uniquePhone(), fullName: 'Test Buyer', passwordHash: await hashPassword('password123') },
  });
}

async function anyBranch() {
  return prisma.branch.findFirstOrThrow();
}

async function anyCategory() {
  return prisma.category.findFirstOrThrow();
}

let productCounter = 0;
async function makeProduct(price = 1000) {
  const category = await anyCategory();
  const n = `${Date.now()}-${productCounter++}`;
  return prisma.product.create({
    data: { name: `Test product ${n}`, slug: `test-product-${n}`, price, stockQty: 5, categoryId: category.id },
  });
}

let orderCounter = 0;
// A valid pickup order: subtotal 2000, no delivery fee, 30% deposit.
function orderData(userId: number, branchId: number, overrides: Record<string, unknown> = {}) {
  return {
    orderNumber: `TEST-${Date.now()}-${orderCounter++}`,
    userId,
    branchId,
    fulfilmentType: FulfilmentType.PICKUP,
    slot: 'Mon 14:00-16:00',
    contactName: 'Test Buyer',
    contactPhone: '0781234567',
    subtotal: 2000,
    deliveryFee: 0,
    total: 2000,
    depositAmount: 600,
    balanceDue: 1400,
    ...overrides,
  };
}

beforeAll(async () => {
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seed data', () => {
  // The API tests add their own categories, branches and admins to this database,
  // so this test counts only the rows the seed itself makes.
  test('1. seed loads 11 categories, 789 products, 9 branches and 1 admin', async () => {
    const branchNames = (JSON.parse(readFileSync(join(__dirname, '../prisma/data/branches.json'), 'utf8')) as { name: string }[]).map((b) => b.name);
    assert.equal(await prisma.category.count({ where: { products: { some: { legacyId: { not: null } } } } }), 11);
    assert.equal(await prisma.product.count({ where: { legacyId: { not: null } } }), 789);
    // The two bread baskets priced 1 RWF in the source (a placeholder) are hidden from the shop.
    const placeholders = await prisma.product.findMany({ where: { legacyId: { in: [530001, 530002] } } });
    assert.deepEqual(placeholders.map((p) => p.isActive), [false, false]);
    assert.equal(await prisma.branch.count({ where: { name: { in: branchNames } } }), 9);
    assert.equal(await prisma.user.count({ where: { role: Role.ADMIN, phone: process.env.SEED_ADMIN_PHONE } }), 1);
  });
});

describe('unique rules', () => {
  test('2. two users cannot share a phone number', async () => {
    const buyer = await makeBuyer();
    await expectDbError(
      prisma.user.create({ data: { phone: buyer.phone, fullName: 'Copy', passwordHash: 'x' } }),
      /P2002|unique/i,
    );
  });

  test('3. a user has one cart, and a cart has one line per product', async () => {
    const buyer = await makeBuyer();
    const product = await makeProduct();
    const cart = await prisma.cart.create({ data: { userId: buyer.id } });
    await expectDbError(prisma.cart.create({ data: { userId: buyer.id } }), /P2002|unique/i);
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: product.id, quantity: 1 } });
    await expectDbError(
      prisma.cartItem.create({ data: { cartId: cart.id, productId: product.id, quantity: 2 } }),
      /P2002|unique/i,
    );
    await expectDbError(
      prisma.cartItem.update({ where: { cartId_productId: { cartId: cart.id, productId: product.id } }, data: { quantity: 0 } }),
      /cart_items_quantity_positive/,
    );
  });

  test('4. a product can be in a user wishlist only once', async () => {
    const buyer = await makeBuyer();
    const product = await makeProduct();
    await prisma.wishlistItem.create({ data: { userId: buyer.id, productId: product.id } });
    await expectDbError(
      prisma.wishlistItem.create({ data: { userId: buyer.id, productId: product.id } }),
      /P2002|unique/i,
    );
  });

  test('14. payment references are unique', async () => {
    const buyer = await makeBuyer();
    const order = await prisma.order.create({ data: orderData(buyer.id, (await anyBranch()).id) });
    const payment = {
      orderId: order.id,
      kind: PaymentKind.DEPOSIT,
      provider: PaymentProvider.MTN_MOMO,
      amount: 600,
      reference: `REF-${Date.now()}`,
    };
    await prisma.payment.create({ data: payment });
    await expectDbError(prisma.payment.create({ data: payment }), /P2002|unique/i);
  });
});

describe('orders', () => {
  test('5. an order must point to an existing branch', async () => {
    const buyer = await makeBuyer();
    await expectDbError(prisma.order.create({ data: orderData(buyer.id, 999_999) }), /P2003|foreign key/i);
  });

  test('6. order money must add up', async () => {
    const buyer = await makeBuyer();
    const branch = await anyBranch();
    await prisma.order.create({ data: orderData(buyer.id, branch.id) }); // the valid one works
    await expectDbError(
      prisma.order.create({ data: orderData(buyer.id, branch.id, { total: 2500, balanceDue: 1900 }) }),
      /orders_total_adds_up/,
    );
    await expectDbError(
      prisma.order.create({ data: orderData(buyer.id, branch.id, { depositAmount: 500 }) }),
      /orders_deposit_plus_balance_is_total/,
    );
    // The small-order fee is part of the total (delivery-fee migration).
    await prisma.order.create({ data: orderData(buyer.id, branch.id, { smallOrderFee: 500, total: 2500, depositAmount: 750, balanceDue: 1750 }) });
    await expectDbError(
      prisma.order.create({ data: orderData(buyer.id, branch.id, { smallOrderFee: 500 }) }),
      /orders_total_adds_up/,
    );
  });

  test('map positions come in valid pairs', async () => {
    const buyer = await makeBuyer();
    const address = { userId: buyer.id, label: 'Home', street: 'KG 1 Ave', district: 'Gasabo' };
    await prisma.address.create({ data: { ...address, latitude: -1.95, longitude: 30.06 } });
    await expectDbError(prisma.address.create({ data: { ...address, latitude: -1.95 } }), /addresses_coordinates_valid/);
    await expectDbError(prisma.address.create({ data: { ...address, latitude: -95, longitude: 30 } }), /addresses_coordinates_valid/);
    await expectDbError(
      prisma.branch.create({ data: { name: `Bad Pin ${Date.now()}`, slug: `bad-pin-${Date.now()}`, district: 'X', address: 'Y', longitude: 30 } }),
      /branches_coordinates_valid/,
    );
  });

  test('7. a delivery order needs a delivery address', async () => {
    const buyer = await makeBuyer();
    const branch = await anyBranch();
    const delivery = { fulfilmentType: FulfilmentType.DELIVERY, deliveryFee: 1000, total: 3000, depositAmount: 900, balanceDue: 2100 };
    await expectDbError(
      prisma.order.create({ data: orderData(buyer.id, branch.id, delivery) }),
      /orders_delivery_needs_address/,
    );
    const ok = await prisma.order.create({
      data: orderData(buyer.id, branch.id, { ...delivery, deliveryAddress: 'KG 11 Ave, Kimironko' }),
    });
    assert.equal(ok.status, OrderStatus.PENDING_PAYMENT);
  });

  test('8. order line total = unit price x quantity, quantity above 0', async () => {
    const buyer = await makeBuyer();
    const order = await prisma.order.create({ data: orderData(buyer.id, (await anyBranch()).id) });
    const product = await makeProduct(1000);
    const line = { orderId: order.id, productId: product.id, productName: product.name, unitPrice: 1000 };
    await prisma.orderItem.create({ data: { ...line, quantity: 2, lineTotal: 2000 } });
    await expectDbError(
      prisma.orderItem.create({ data: { ...line, quantity: 2, lineTotal: 1500 } }),
      /order_items_line_total_matches/,
    );
    await expectDbError(
      prisma.orderItem.create({ data: { ...line, quantity: 0, lineTotal: 0 } }),
      /order_items_quantity_positive/,
    );
  });

  test('11. deleting an ordered product keeps the order line with its name and price', async () => {
    const buyer = await makeBuyer();
    const order = await prisma.order.create({ data: orderData(buyer.id, (await anyBranch()).id) });
    const product = await makeProduct(1000);
    const item = await prisma.orderItem.create({
      data: { orderId: order.id, productId: product.id, productName: product.name, unitPrice: 1000, quantity: 2, lineTotal: 2000 },
    });
    await prisma.product.delete({ where: { id: product.id } });
    const kept = await prisma.orderItem.findUniqueOrThrow({ where: { id: item.id } });
    assert.equal(kept.productId, null);
    assert.equal(kept.productName, product.name);
    assert.equal(kept.unitPrice, 1000);
  });

  test('status history records who changed an order', async () => {
    const buyer = await makeBuyer();
    const order = await prisma.order.create({ data: orderData(buyer.id, (await anyBranch()).id) });
    await prisma.orderStatusHistory.create({
      data: { orderId: order.id, changedById: buyer.id, fromStatus: null, toStatus: OrderStatus.PENDING_PAYMENT },
    });
    const history = await prisma.orderStatusHistory.findMany({ where: { orderId: order.id }, include: { changedBy: true } });
    assert.equal(history.length, 1);
    assert.equal(history[0].changedBy.id, buyer.id);
  });
});

describe('catalogue', () => {
  test('9. prices and stock are never negative, and a discount is below the price', async () => {
    const product = await makeProduct(1000);
    await expectDbError(prisma.product.update({ where: { id: product.id }, data: { stockQty: -1 } }), /products_stock_not_negative/);
    await expectDbError(prisma.product.update({ where: { id: product.id }, data: { price: 0 } }), /products_price_positive/);
    await expectDbError(
      prisma.product.update({ where: { id: product.id }, data: { discountPrice: 1000 } }),
      /products_discount_below_price/,
    );
    const discounted = await prisma.product.update({ where: { id: product.id }, data: { discountPrice: 900 } });
    assert.equal(discounted.discountPrice, 900);
  });

  test('12. a category that still has products cannot be deleted', async () => {
    const category = await anyCategory();
    await expectDbError(prisma.category.delete({ where: { id: category.id } }), /P2003|P2014|foreign key|relation/i);
  });
});

describe('users', () => {
  test('10. only branch reps can belong to a branch', async () => {
    const branch = await anyBranch();
    await expectDbError(
      prisma.user.create({ data: { phone: uniquePhone(), fullName: 'Buyer', passwordHash: 'x', branchId: branch.id } }),
      /users_branch_only_for_reps/,
    );
    const rep = await prisma.user.create({
      data: { phone: uniquePhone(), fullName: 'Rep', passwordHash: 'x', role: Role.BRANCH_REP, branchId: branch.id },
    });
    assert.equal(rep.branchId, branch.id);
  });

  test('13. a user with orders cannot be deleted; without orders their cart, addresses and tokens go too', async () => {
    const withOrder = await makeBuyer();
    await prisma.order.create({ data: orderData(withOrder.id, (await anyBranch()).id) });
    await expectDbError(prisma.user.delete({ where: { id: withOrder.id } }), /P2003|P2014|foreign key|relation/i);

    const buyer = await makeBuyer();
    await prisma.cart.create({ data: { userId: buyer.id } });
    await prisma.address.create({ data: { userId: buyer.id, label: 'Home', street: 'KN 5 Rd', district: 'Nyarugenge' } });
    await prisma.refreshToken.create({ data: { userId: buyer.id, tokenHash: `hash-${Date.now()}`, expiresAt: new Date(Date.now() + 86_400_000) } });
    await prisma.user.delete({ where: { id: buyer.id } });
    assert.equal(await prisma.cart.count({ where: { userId: buyer.id } }), 0);
    assert.equal(await prisma.address.count({ where: { userId: buyer.id } }), 0);
    assert.equal(await prisma.refreshToken.count({ where: { userId: buyer.id } }), 0);
  });

  test('passwords are stored hashed and can be verified', async () => {
    const { verifyPassword } = await import('../src/common/password.js');
    const hash = await hashPassword('password123');
    assert.match(hash, /^scrypt\$/);
    assert.equal(await verifyPassword('password123', hash), true);
    assert.equal(await verifyPassword('wrong-pass', hash), false);
  });
});
