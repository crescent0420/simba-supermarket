// "Views" turn database rows into the exact JSON shapes promised in docs/api/openapi.yaml.
// Keeping them in one place means a password hash or a payer's phone number can never leak
// by accident: only the fields listed here are ever sent.
import type { Prisma, Role } from '../generated/prisma/client.js';

// ---------------------------------------------------------------- users
export const userInclude = { branch: { select: { id: true, name: true } } } satisfies Prisma.UserInclude;
type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

export function userView(u: UserRow) {
  return {
    id: u.id,
    phone: u.phone,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    status: u.status,
    branch: u.branch ? { id: u.branch.id, name: u.branch.name } : null,
    createdAt: u.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------- addresses
type AddressRow = Prisma.AddressGetPayload<object>;

export function addressView(a: AddressRow) {
  return {
    id: a.id,
    label: a.label,
    street: a.street,
    ...(a.sector !== null && { sector: a.sector }),
    district: a.district,
    city: a.city,
    ...(a.instructions !== null && { instructions: a.instructions }),
    ...(a.latitude !== null && a.longitude !== null && { latitude: a.latitude, longitude: a.longitude }),
    isDefault: a.isDefault,
  };
}

// ---------------------------------------------------------------- catalogue
export const productInclude = { category: { select: { id: true, name: true, slug: true } } } satisfies Prisma.ProductInclude;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

/** Staff see stock numbers; only admins see whether a product is switched off. */
export function productView(p: ProductRow, viewerRole?: Role) {
  const isStaff = viewerRole === 'BRANCH_REP' || viewerRole === 'ADMIN';
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    description: p.description,
    unit: p.unit,
    price: p.price,
    discountPrice: p.discountPrice,
    currentPrice: p.discountPrice ?? p.price,
    imageUrl: p.imageUrl,
    inStock: p.stockQty > 0,
    ...(isStaff && { stockQty: p.stockQty }),
    ...(viewerRole === 'ADMIN' && { isActive: p.isActive }),
    category: { id: p.category.id, name: p.category.name, slug: p.category.slug },
  };
}

type CategoryRow = Prisma.CategoryGetPayload<object>;

export function categoryView(c: CategoryRow, productCount?: number) {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId,
    isActive: c.isActive,
    ...(productCount !== undefined && { productCount }),
  };
}

type BranchRow = Prisma.BranchGetPayload<object>;

export function branchView(b: BranchRow) {
  return {
    id: b.id,
    name: b.name,
    slug: b.slug,
    district: b.district,
    address: b.address,
    phone: b.phone,
    openingHours: b.openingHours,
    latitude: b.latitude,
    longitude: b.longitude,
    isActive: b.isActive,
  };
}

// ---------------------------------------------------------------- orders
export const orderSummaryInclude = {
  branch: { select: { id: true, name: true } },
  _count: { select: { items: true } },
} satisfies Prisma.OrderInclude;
type OrderSummaryRow = Prisma.OrderGetPayload<{ include: typeof orderSummaryInclude }>;

export function orderSummaryView(o: OrderSummaryRow) {
  return {
    orderNumber: o.orderNumber,
    status: o.status,
    fulfilmentType: o.fulfilmentType,
    total: o.total,
    balanceDue: o.balanceDue,
    branch: { id: o.branch.id, name: o.branch.name },
    itemCount: o._count.items,
    contactName: o.contactName,
    createdAt: o.createdAt.toISOString(),
  };
}

export const orderInclude = {
  ...orderSummaryInclude,
  items: { orderBy: { id: 'asc' } },
  payments: { orderBy: { id: 'asc' } },
  statusHistory: {
    orderBy: { id: 'asc' },
    include: { changedBy: { select: { id: true, fullName: true, role: true } } },
  },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export function orderView(o: OrderRow) {
  return {
    ...orderSummaryView(o),
    slot: o.slot,
    contactPhone: o.contactPhone,
    deliveryAddress: o.deliveryAddress,
    notes: o.notes,
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    smallOrderFee: o.smallOrderFee,
    distanceMeters: o.distanceMeters,
    depositAmount: o.depositAmount,
    items: o.items.map((i) => ({
      productId: i.productId,
      productName: i.productName,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    // The payer's phone number is kept in the database but never sent back.
    payments: o.payments.map((p) => ({
      kind: p.kind,
      provider: p.provider,
      status: p.status,
      amount: p.amount,
      reference: p.reference,
      failureReason: p.failureReason,
      paidAt: p.paidAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
    })),
    statusHistory: o.statusHistory.map((h) => ({
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      changedBy: h.changedBy,
      createdAt: h.createdAt.toISOString(),
    })),
  };
}
