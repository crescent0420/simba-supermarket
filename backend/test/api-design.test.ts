// Step 3 checks: the API design (docs/api/openapi.yaml) matches the permission matrix
// (src/auth/permissions.ts) and the approved requirements. No database needed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { parse } from 'yaml';
import { PERMISSIONS, type Permission, type RoleName, scopeFor } from '../src/auth/permissions.js';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;
const spec = parse(readFileSync(new URL('../../docs/api/openapi.yaml', import.meta.url), 'utf8'));

interface Operation {
  method: string;
  path: string;
  operationId: string;
  permission: string;
  scope?: string;
  isPublic: boolean;
  responses: Record<string, unknown>;
}

const operations: Operation[] = Object.entries(spec.paths as Record<string, Record<string, any>>).flatMap(
  ([path, item]) =>
    METHODS.filter((m) => item[m]).map((m) => ({
      method: m.toUpperCase(),
      path,
      operationId: item[m].operationId,
      permission: item[m]['x-permission'],
      scope: item[m]['x-scope'],
      isPublic: Array.isArray(item[m].security) && item[m].security.length === 0,
      responses: item[m].responses,
    })),
);
const label = (op: Operation) => `${op.method} ${op.path}`;

describe('API design matches the permission matrix', () => {
  test('every operation names a permission that exists in the matrix (or "public")', () => {
    for (const op of operations) {
      assert.ok(op.permission, `${label(op)} has no x-permission`);
      assert.ok(op.permission === 'public' || op.permission in PERMISSIONS, `${label(op)}: unknown permission ${op.permission}`);
    }
  });

  test('every permission in the matrix is used by at least one operation', () => {
    const used = new Set(operations.map((op) => op.permission));
    const unused = Object.keys(PERMISSIONS).filter((p) => !used.has(p));
    assert.deepEqual(unused, []);
  });

  test('an operation is public (no token) exactly when guests are allowed', () => {
    for (const op of operations) {
      const guestAllowed = op.permission === 'public' || scopeFor(op.permission as Permission, 'GUEST') !== null;
      assert.equal(op.isPublic, guestAllowed, `${label(op)}: public=${op.isPublic} but guest allowed=${guestAllowed}`);
    }
  });

  test('x-scope lists exactly the scopes the matrix gives the allowed roles', () => {
    for (const op of operations) {
      if (op.permission === 'public' || op.isPublic) continue;
      const roles: RoleName[] = ['BUYER', 'BRANCH_REP', 'ADMIN'];
      const expected = [...new Set(roles.map((r) => scopeFor(op.permission as Permission, r)).filter((s) => s && s !== 'any'))];
      const declared = (op.scope ?? '').split('|').map((s) => s.trim()).filter(Boolean);
      assert.deepEqual(declared.sort(), (expected as string[]).sort(), `${label(op)} (${op.permission})`);
    }
  });

  test('protected operations document 401, and operations not open to every role document 403 or 404', () => {
    for (const op of operations) {
      if (op.isPublic || op.permission === 'public') continue;
      assert.ok(op.responses['401'], `${label(op)} is missing 401`);
      const rule = PERMISSIONS[op.permission as Permission] as Record<string, string>;
      const allLoggedInRoles = ['BUYER', 'BRANCH_REP', 'ADMIN'].every((r) => r in rule);
      if (!allLoggedInRoles) {
        assert.ok(op.responses['403'] || op.responses['404'], `${label(op)} is missing 403/404`);
      }
    }
  });

  test('operation ids are unique', () => {
    const ids = operations.map((op) => op.operationId);
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe('API design covers the MVP requirements', () => {
  const ids = new Set(operations.map((op) => op.operationId));
  const mvp: Record<string, string[]> = {
    '1. Catalogue': ['listProducts', 'listCategories', 'listBranches'],
    '2. Product page': ['getProduct', 'listRelatedProducts'],
    '3. Accounts': ['register', 'login', 'refreshTokens', 'logout', 'getMe', 'updateMe', 'changePassword'],
    '4. Cart': ['getCart', 'addCartItem', 'updateCartItem', 'removeCartItem', 'mergeCart'],
    '5. Checkout': ['listAddresses', 'createAddress', 'createOrder'],
    '6. Payment (simulated)': ['payDeposit', 'recordBalancePayment'],
    '7. My orders': ['listOrders', 'getOrder', 'cancelOrder'],
    '8. Staff dashboard': ['getDashboardSummary', 'advanceOrderStatus', 'updateStock'],
    '9. Admin': ['createProduct', 'updateProduct', 'createCategory', 'updateCategory', 'createBranch', 'updateBranch', 'listUsers', 'createStaff', 'changeRole', 'setUserStatus'],
  };
  for (const [feature, needed] of Object.entries(mvp)) {
    test(`${feature} has its endpoints`, () => {
      assert.deepEqual(needed.filter((id) => !ids.has(id)), []);
    });
  }

  test('enums in the API match the database enums', () => {
    const prisma = readFileSync(new URL('../prisma/schema.prisma', import.meta.url), 'utf8');
    for (const name of ['Role', 'UserStatus', 'FulfilmentType', 'OrderStatus', 'PaymentKind', 'PaymentProvider', 'PaymentStatus']) {
      const block = prisma.match(new RegExp(`enum ${name} \\{([^}]*)\\}`))?.[1] ?? '';
      const dbValues = block.split(/\s+/).filter(Boolean);
      assert.deepEqual(spec.components.schemas[name].enum, dbValues, name);
    }
  });
});
