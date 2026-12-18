import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from 'dotenv';
import { createPrismaClient } from '../src/db.js';
import { hashPassword } from '../src/common/password.js';
import { Role } from '../src/generated/prisma/client.js';
import { slugify } from '../src/common/slug.js';

config({ path: process.env.ENV_FILE ?? '.env', quiet: true });

interface SourceProduct {
  id: number;
  name: string;
  price: number;
  category: string;
  inStock: boolean;
  image: string;
  unit: string;
}

interface SourceBranch {
  name: string;
  slug: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
}

async function readJson<T>(relativePath: string): Promise<T> {
  return JSON.parse(await readFile(join(__dirname, relativePath), 'utf8')) as T;
}

// The seed uses upsert everywhere, so running it twice gives the same result.
// With --if-empty (used when the live server starts) it only fills an EMPTY database, so it never
// overwrites prices or stock that an admin has changed on the live site.
async function main() {
  const prisma = createPrismaClient();
  try {
    if (process.argv.includes('--if-empty') && (await prisma.product.count()) > 0) {
      console.log('Seed skipped: the database already has products.');
      return;
    }
    const { products } = await readJson<{ products: SourceProduct[] }>('./data/products.json');
    const branches = await readJson<SourceBranch[]>('./data/branches.json');

    // 1. Categories, taken from the product list.
    const categoryNames = [...new Set(products.map((p) => p.category))].sort();
    const categoryIds = new Map<string, number>();
    for (const name of categoryNames) {
      const category = await prisma.category.upsert({
        where: { slug: slugify(name) },
        update: { name },
        create: { name, slug: slugify(name) },
      });
      categoryIds.set(name, category.id);
    }

    // 2. Products. Names are not unique in the source data, so the slug ends with the old id.
    // The source has no stock numbers, only inStock, so in-stock items start with 50 units.
    for (const p of products) {
      const data = {
        name: p.name,
        slug: `${slugify(p.name)}-${p.id}`,
        unit: p.unit || 'Pcs',
        price: Math.round(p.price),
        imageUrl: p.image || null,
        stockQty: p.inStock ? 50 : 0,
        categoryId: categoryIds.get(p.category)!,
      };
      await prisma.product.upsert({
        where: { legacyId: p.id },
        update: data,
        // A price of 1 RWF in the source is a placeholder (two bakery baskets): start hidden.
        create: { legacyId: p.id, ...data, isActive: p.price > 1 },
      });
    }

    // 3. Branches (sample data: no real phone numbers).
    for (const b of branches) {
      await prisma.branch.upsert({ where: { slug: b.slug }, update: b, create: b });
    }

    // 4. First admin account, from environment variables (never hard-coded).
    const phone = process.env.SEED_ADMIN_PHONE;
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!phone || !password || password.length < 8) {
      throw new Error('Set SEED_ADMIN_PHONE and SEED_ADMIN_PASSWORD (min 8 characters) in your .env file.');
    }
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (!existing) {
      await prisma.user.create({
        data: {
          phone,
          fullName: process.env.SEED_ADMIN_NAME ?? 'Simba Admin',
          role: Role.ADMIN,
          passwordHash: await hashPassword(password),
        },
      });
    }

    const counts = {
      categories: await prisma.category.count(),
      products: await prisma.product.count(),
      branches: await prisma.branch.count(),
      admins: await prisma.user.count({ where: { role: Role.ADMIN } }),
    };
    console.log('Seed complete:', counts);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
