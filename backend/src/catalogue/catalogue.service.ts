import { Injectable } from '@nestjs/common';
import type { Prisma, Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import { paging, type Page } from '../common/paging.js';
import { slugify } from '../common/slug.js';
import { coordinatePair } from '../common/coordinates.js';
import { branchView, categoryView, productInclude, productView } from '../common/views.js';

export interface ProductQuery {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'name_asc' | 'newest';
  visibility?: 'active' | 'hidden' | 'all';
  page?: number;
  pageSize?: number;
}

export interface ProductInput {
  name: string;
  description?: string;
  unit?: string;
  price: number;
  discountPrice?: number;
  imageUrl?: string;
  stockQty?: number;
  categoryId: number;
}

export type ProductUpdate = Partial<Omit<ProductInput, 'stockQty' | 'description' | 'discountPrice' | 'imageUrl'>> & {
  description?: string | null;
  discountPrice?: number | null;
  imageUrl?: string | null;
  isActive?: boolean;
};

export interface BranchInput {
  name: string;
  district: string;
  address: string;
  phone?: string | null;
  openingHours?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  isActive?: boolean;
}

const SORT: Record<NonNullable<ProductQuery['sort']>, Prisma.ProductOrderByWithRelationInput[]> = {
  // "relevance" keeps the original catalogue order. A real ranking needs full-text search (later).
  relevance: [{ id: 'asc' }],
  price_asc: [{ price: 'asc' }, { id: 'asc' }],
  price_desc: [{ price: 'desc' }, { id: 'asc' }],
  name_asc: [{ name: 'asc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
};

@Injectable()
export class CatalogueService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- products
  async listProducts(query: ProductQuery, viewerRole?: Role): Promise<Page<ReturnType<typeof productView>>> {
    const { page, pageSize, skip, take } = paging(query);
    // Price filters use the regular price; the shop shows discounts on top.
    // Only admins may look at hidden products; for anyone else `visibility` is ignored.
    const visibility = viewerRole === 'ADMIN' ? (query.visibility ?? 'active') : 'active';
    const where: Prisma.ProductWhereInput = {
      ...(visibility === 'active' && { isActive: true }),
      ...(visibility === 'hidden' && { isActive: false }),
      category: { ...(visibility === 'active' && { isActive: true }), ...(query.category && { slug: query.category }) },
      ...(query.q && { name: { contains: query.q, mode: 'insensitive' } }),
      ...((query.minPrice !== undefined || query.maxPrice !== undefined) && {
        price: { gte: query.minPrice, lte: query.maxPrice },
      }),
      ...(query.inStock === true && { stockQty: { gt: 0 } }),
      ...(query.inStock === false && { stockQty: 0 }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({ where, include: productInclude, orderBy: SORT[query.sort ?? 'relevance'], skip, take }),
      this.prisma.product.count({ where }),
    ]);
    return { items: rows.map((p) => productView(p, viewerRole)), page, pageSize, total };
  }

  /** Inactive products are hidden from everyone except admins. */
  async getProduct(slug: string, viewerRole?: Role) {
    const product = await this.prisma.product.findUnique({ where: { slug }, include: productInclude });
    if (!product || (!product.isActive && viewerRole !== 'ADMIN')) throw ApiError.notFound('Product');
    return productView(product, viewerRole);
  }

  async relatedProducts(slug: string, viewerRole?: Role) {
    const product = await this.prisma.product.findUnique({ where: { slug } });
    if (!product || (!product.isActive && viewerRole !== 'ADMIN')) throw ApiError.notFound('Product');
    const rows = await this.prisma.product.findMany({
      where: { categoryId: product.categoryId, isActive: true, id: { not: product.id } },
      include: productInclude,
      orderBy: [{ stockQty: 'desc' }, { id: 'asc' }],
      take: 8,
    });
    return rows.map((p) => productView(p, viewerRole));
  }

  async createProduct(input: ProductInput) {
    await this.requireCategory(input.categoryId);
    this.checkDiscount(input.price, input.discountPrice);
    const product = await this.prisma.$transaction(async (tx) => {
      // Product names repeat in the data, so the slug gets the new id at the end (like the seed).
      const created = await tx.product.create({
        data: {
          name: input.name.trim(),
          slug: `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          description: input.description,
          unit: input.unit ?? 'Pcs',
          price: input.price,
          discountPrice: input.discountPrice,
          imageUrl: input.imageUrl,
          stockQty: input.stockQty ?? 0,
          categoryId: input.categoryId,
        },
      });
      return tx.product.update({
        where: { id: created.id },
        data: { slug: `${slugify(created.name)}-${created.id}` },
        include: productInclude,
      });
    });
    return productView(product, 'ADMIN');
  }

  async updateProduct(id: number, input: ProductUpdate) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Product');
    if (input.categoryId !== undefined) await this.requireCategory(input.categoryId);
    const price = input.price ?? existing.price;
    const discountPrice = input.discountPrice === undefined ? existing.discountPrice : input.discountPrice;
    this.checkDiscount(price, discountPrice);
    // The slug stays the same even if the name changes, so shared links keep working.
    // Fields are copied one by one, so an extra field in the body (e.g. stockQty or slug) is ignored.
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        name: input.name?.trim(),
        description: input.description,
        unit: input.unit,
        price: input.price,
        discountPrice: input.discountPrice,
        imageUrl: input.imageUrl,
        categoryId: input.categoryId,
        isActive: input.isActive,
      },
      include: productInclude,
    });
    return productView(product, 'ADMIN');
  }

  /** Staff set the stock count (the shop has one shared stock in this version). */
  async updateStock(id: number, stockQty: number, viewerRole: Role) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Product');
    const product = await this.prisma.product.update({ where: { id }, data: { stockQty }, include: productInclude });
    return productView(product, viewerRole);
  }

  private async requireCategory(categoryId: number) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [{ field: 'categoryId', message: 'No such category' }]);
    }
  }

  private checkDiscount(price: number, discountPrice: number | null | undefined) {
    if (discountPrice != null && discountPrice >= price) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
        { field: 'discountPrice', message: 'Must be lower than the price' },
      ]);
    }
  }

  // ---------------------------------------------------------------- categories
  async listCategories(viewerRole?: Role) {
    const isAdmin = viewerRole === 'ADMIN';
    const rows = await this.prisma.category.findMany({
      where: isAdmin ? {} : { isActive: true },
      include: { _count: { select: { products: { where: { isActive: true } } } } },
      orderBy: { name: 'asc' },
    });
    return rows.map((c) => categoryView(c, c._count.products));
  }

  async createCategory(input: { name: string; parentId?: number }) {
    if (input.parentId !== undefined) await this.requireParent(input.parentId);
    const name = input.name.trim();
    await this.requireFreeName('category', name);
    return categoryView(await this.prisma.category.create({ data: { name, slug: slugify(name), parentId: input.parentId } }), 0);
  }

  async updateCategory(id: number, input: { name?: string; parentId?: number | null; isActive?: boolean }) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Category');
    if (input.parentId != null) {
      await this.requireParent(input.parentId);
      if (await this.isSelfOrDescendant(id, input.parentId)) {
        throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
          { field: 'parentId', message: 'A category cannot be moved under itself' },
        ]);
      }
    }
    if (input.isActive === false) {
      const active = await this.prisma.product.count({ where: { categoryId: id, isActive: true } });
      if (active > 0) {
        throw new ApiError('CONFLICT', `This category still has ${active} active products. Move or deactivate them first.`);
      }
    }
    const name = input.name?.trim();
    if (name && name !== existing.name) await this.requireFreeName('category', name);
    const category = await this.prisma.category.update({
      where: { id },
      data: { ...(name && { name, slug: slugify(name) }), parentId: input.parentId, isActive: input.isActive },
    });
    const productCount = await this.prisma.product.count({ where: { categoryId: id, isActive: true } });
    return categoryView(category, productCount);
  }

  private async requireParent(parentId: number) {
    if (!(await this.prisma.category.findUnique({ where: { id: parentId } }))) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [{ field: 'parentId', message: 'No such category' }]);
    }
  }

  /** True if `candidateParentId` is the category itself or one of its children, grandchildren, ... */
  private async isSelfOrDescendant(categoryId: number, candidateParentId: number) {
    let current: number | null = candidateParentId;
    for (let depth = 0; current !== null && depth < 50; depth++) {
      if (current === categoryId) return true;
      const row: { parentId: number | null } | null = await this.prisma.category.findUnique({
        where: { id: current },
        select: { parentId: true },
      });
      current = row?.parentId ?? null;
    }
    return false;
  }

  // ---------------------------------------------------------------- branches
  async listBranches(viewerRole?: Role) {
    const rows = await this.prisma.branch.findMany({
      where: viewerRole === 'ADMIN' ? {} : { isActive: true },
      orderBy: { name: 'asc' },
    });
    return rows.map(branchView);
  }

  async createBranch(input: BranchInput) {
    coordinatePair(input.latitude, input.longitude);
    const name = input.name.trim();
    await this.requireFreeName('branch', name);
    const branch = await this.prisma.branch.create({
      data: {
        name,
        slug: slugify(name),
        district: input.district,
        address: input.address,
        phone: input.phone,
        openingHours: input.openingHours,
        latitude: input.latitude,
        longitude: input.longitude,
      },
    });
    return branchView(branch);
  }

  async updateBranch(id: number, input: Partial<BranchInput>) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Branch');
    // Moving the pin means sending both numbers (or both null to stop delivering from this branch).
    if (input.latitude !== undefined || input.longitude !== undefined) coordinatePair(input.latitude ?? null, input.longitude ?? null);
    const name = input.name?.trim();
    if (name && name !== existing.name) await this.requireFreeName('branch', name);
    const branch = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(name && { name, slug: slugify(name) }),
        district: input.district,
        address: input.address,
        phone: input.phone,
        openingHours: input.openingHours,
        latitude: input.latitude,
        longitude: input.longitude,
        isActive: input.isActive,
      },
    });
    return branchView(branch);
  }

  /** Names (and so slugs) must be unique: a clear 409 is better than a database error. */
  private async requireFreeName(kind: 'category' | 'branch', name: string) {
    const slug = slugify(name);
    const taken =
      kind === 'category'
        ? await this.prisma.category.findFirst({ where: { OR: [{ name }, { slug }] } })
        : await this.prisma.branch.findFirst({ where: { OR: [{ name }, { slug }] } });
    if (taken) throw new ApiError('CONFLICT', `A ${kind} with this name already exists`, { field: 'name' });
  }
}
