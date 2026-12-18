// The role-permission matrix, as code. This file is the single source of truth:
// the API design (docs/api/openapi.yaml, `x-permission`) is checked against it by
// test/api-design.test.ts, and the NestJS permission guard will read it in Step 4.
//
// Scope says which rows a role may touch:
//   'any'        no ownership check (public data, or the action itself has no owner)
//   'own'        only rows that belong to the caller
//   'own-branch' only orders and staff of the rep's branch
//   'all'        every row
// A role that is not listed for a permission is refused (403).

export type RoleName = 'GUEST' | 'BUYER' | 'BRANCH_REP' | 'ADMIN';
export type Scope = 'any' | 'own' | 'own-branch' | 'all';

export const PERMISSIONS = {
  // Catalogue
  'catalogue.read': { GUEST: 'any', BUYER: 'any', BRANCH_REP: 'any', ADMIN: 'any' },
  'product.manage': { ADMIN: 'all' },
  'category.manage': { ADMIN: 'all' },
  'stock.update': { BRANCH_REP: 'all', ADMIN: 'all' },
  // Account
  'auth.register': { GUEST: 'any' },
  'auth.login': { GUEST: 'any' },
  // One-click demo accounts for visitors (a demo shopper and a demo branch rep), see AuthService.demoLogin.
  'auth.demo': { GUEST: 'any' },
  'profile.manage': { BUYER: 'own', BRANCH_REP: 'own', ADMIN: 'own' },
  'address.manage': { BUYER: 'own' },
  // Cart (a guest's cart lives in the browser, so the API only serves buyers)
  'cart.manage': { BUYER: 'own' },
  'wishlist.manage': { BUYER: 'own' },
  // Orders
  'order.create': { BUYER: 'own' },
  'order.read': { BUYER: 'own', BRANCH_REP: 'own-branch', ADMIN: 'all' },
  'order.cancel': { BUYER: 'own', BRANCH_REP: 'own-branch', ADMIN: 'all' },
  'order.updateStatus': { BRANCH_REP: 'own-branch', ADMIN: 'all' },
  'payment.recordBalance': { BRANCH_REP: 'own-branch', ADMIN: 'all' },
  // Dashboard
  'dashboard.read': { BRANCH_REP: 'own-branch', ADMIN: 'all' },
  // Admin
  'branch.manage': { ADMIN: 'all' },
  'user.read': { ADMIN: 'all' },
  'staff.manage': { ADMIN: 'all' },
  'user.suspend': { ADMIN: 'all' },
} as const satisfies Record<string, Partial<Record<RoleName, Scope>>>;

export type Permission = keyof typeof PERMISSIONS;

/** Which rows `role` may touch with `permission`, or null if it is refused. */
export function scopeFor(permission: Permission, role: RoleName): Scope | null {
  const rule = PERMISSIONS[permission] as Partial<Record<RoleName, Scope>>;
  return rule[role] ?? null;
}
