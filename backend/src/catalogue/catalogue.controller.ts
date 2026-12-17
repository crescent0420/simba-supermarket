import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Me, type CurrentUser } from '../auth/current-user.js';
import { RequirePermission } from '../auth/require-permission.js';
import { optionalBool, optionalInt, optionalString } from '../common/query.js';
import {
  CatalogueService,
  type BranchInput,
  type ProductInput,
  type ProductQuery,
  type ProductUpdate,
} from './catalogue.service.js';

// Reading the catalogue is open to everyone (GUEST included). When a logged-in staff member
// or admin reads it, `me` is set and they also see stock numbers / inactive items.
@Controller()
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get('products')
  @RequirePermission('catalogue.read')
  listProducts(@Query() query: Record<string, unknown>, @Me() me?: CurrentUser) {
    const parsed: ProductQuery = {
      q: optionalString(query.q),
      category: optionalString(query.category),
      minPrice: optionalInt(query.minPrice),
      maxPrice: optionalInt(query.maxPrice),
      inStock: optionalBool(query.inStock),
      sort: optionalString(query.sort) as ProductQuery['sort'],
      visibility: optionalString(query.visibility) as ProductQuery['visibility'],
      page: optionalInt(query.page),
      pageSize: optionalInt(query.pageSize),
    };
    return this.catalogue.listProducts(parsed, me?.role);
  }

  @Post('products')
  @RequirePermission('product.manage')
  createProduct(@Body() body: ProductInput) {
    return this.catalogue.createProduct(body);
  }

  @Get('products/slug/:slug')
  @RequirePermission('catalogue.read')
  getProduct(@Param('slug') slug: string, @Me() me?: CurrentUser) {
    return this.catalogue.getProduct(slug, me?.role);
  }

  @Get('products/slug/:slug/related')
  @RequirePermission('catalogue.read')
  relatedProducts(@Param('slug') slug: string, @Me() me?: CurrentUser) {
    return this.catalogue.relatedProducts(slug, me?.role);
  }

  @Patch('products/:productId')
  @RequirePermission('product.manage')
  updateProduct(@Param('productId', ParseIntPipe) id: number, @Body() body: ProductUpdate) {
    return this.catalogue.updateProduct(id, body);
  }

  @Patch('inventory/:productId')
  @RequirePermission('stock.update')
  updateStock(@Me() me: CurrentUser, @Param('productId', ParseIntPipe) id: number, @Body() body: { stockQty: number }) {
    return this.catalogue.updateStock(id, body.stockQty, me.role);
  }

  @Get('categories')
  @RequirePermission('catalogue.read')
  listCategories(@Me() me?: CurrentUser) {
    return this.catalogue.listCategories(me?.role);
  }

  @Post('categories')
  @RequirePermission('category.manage')
  createCategory(@Body() body: { name: string; parentId?: number }) {
    return this.catalogue.createCategory(body);
  }

  @Patch('categories/:categoryId')
  @RequirePermission('category.manage')
  updateCategory(@Param('categoryId', ParseIntPipe) id: number, @Body() body: { name?: string; parentId?: number | null; isActive?: boolean }) {
    return this.catalogue.updateCategory(id, body);
  }

  @Get('branches')
  @RequirePermission('catalogue.read')
  listBranches(@Me() me?: CurrentUser) {
    return this.catalogue.listBranches(me?.role);
  }

  @Post('branches')
  @RequirePermission('branch.manage')
  createBranch(@Body() body: BranchInput) {
    return this.catalogue.createBranch(body);
  }

  @Patch('branches/:branchId')
  @RequirePermission('branch.manage')
  updateBranch(@Param('branchId', ParseIntPipe) id: number, @Body() body: Partial<BranchInput>) {
    return this.catalogue.updateBranch(id, body);
  }
}
