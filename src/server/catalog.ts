import { and, asc, count, desc, eq, exists, gte, inArray, isNull, lte, or, sql, type SQLWrapper } from 'drizzle-orm';
import { brands, categories, media, productImages, products, productVariants, promotionProducts, promotions } from '../../database/schema';
import { imageSources } from '../lib/image';
import type { CatalogQuery, ProductInput, VariantInput } from '../schemas/catalog';
import type { DB } from './db';
import { HttpError, audit } from './shared';
import { slugRedirects } from './redirects';

export const published = (table: { status: SQLWrapper; deletedAt: SQLWrapper }) =>
  and(eq(table.status, 'published'), isNull(table.deletedAt));
export const activePromotion = (now = new Date().toISOString()) => and(published(promotions),
  or(isNull(promotions.startsAt), lte(promotions.startsAt, now)), or(isNull(promotions.endsAt), gte(promotions.endsAt, now)));

export function listCatalogOptions(db: DB, table: typeof categories | typeof brands, limit = 100) {
  const productField = table === categories ? products.categoryId : products.brandId;
  return db.select({ slug: table.slug, name: table.name }).from(table)
    .where(and(published(table), exists(db.select({ id: products.id }).from(products)
      .where(and(eq(productField, table.id), published(products))))))
    .orderBy(asc(table.sortOrder), asc(table.slug)).limit(limit);
}

const effectivePrice = sql<number | null>`coalesce(${products.salePrice}, ${products.regularPrice})`;
const searchPattern = (value: string) => '%' + value.replace(/[\\%_]/g, '\\$&') + '%';

const publicFields = {
  id: products.id, sku: products.sku, slug: products.slug, name: products.name, model: products.model,
  description: products.description, shortDescription: products.shortDescription, regularPrice: products.regularPrice,
  salePrice: products.salePrice, currency: products.currency, attributes: products.attributes, availability: products.availability, featured: products.featured,
  seoTitle: products.seoTitle, seoDescription: products.seoDescription, canonicalUrl: products.canonicalUrl, noindex: products.noindex, publishedAt: products.publishedAt,
};

export async function listProducts(db: DB, filters: CatalogQuery, pageSize = 12) {
  const conditions = [published(products)];
  const catalogLink = (table: typeof categories | typeof brands, value: string, column: typeof products.categoryId | typeof products.brandId) =>
    inArray(column, db.select({ id: table.id }).from(table).where(and(eq(table.slug, value), eq(table.status, 'published'), isNull(table.deletedAt))));
  if (filters.category) conditions.push(catalogLink(categories, filters.category, products.categoryId));
  if (filters.brand) conditions.push(catalogLink(brands, filters.brand, products.brandId));
  if (filters.q) {
    const term = searchPattern(filters.q);
    conditions.push(or(...[products.name, products.sku, products.model, products.shortDescription].map((column) =>
      sql`${column} like ${term} escape '\\'`)));
  }
  if (filters.availability) conditions.push(eq(products.availability, filters.availability));
  if (filters.min !== undefined) conditions.push(gte(effectivePrice, filters.min));
  if (filters.max !== undefined) conditions.push(lte(effectivePrice, filters.max));
  if (filters.featured) conditions.push(eq(products.featured, true));
  if (filters.promotion) {
    const activePromotions = db.select({ id: promotionProducts.productId }).from(promotionProducts)
      .innerJoin(promotions, eq(promotions.id, promotionProducts.promotionId))
      .where(activePromotion());
    conditions.push(or(sql`${products.salePrice} < ${products.regularPrice}`, inArray(products.id, activePromotions)));
  }
  const orders = {
    latest: [desc(products.publishedAt), asc(products.name)],
    name: [asc(products.name)],
    'price-asc': [sql`${effectivePrice} is null`, asc(effectivePrice)],
    'price-desc': [sql`${effectivePrice} is null`, desc(effectivePrice)],
  };
  const where = and(...conditions);
  const [rows, totals] = await db.batch([
    db.select(publicFields).from(products).where(where).orderBy(...orders[filters.sort], asc(products.id))
      .limit(pageSize).offset((filters.page - 1) * pageSize),
    db.select({ value: count() }).from(products).where(where),
  ]);
  const images = await imagesByProduct(db, rows.map((row) => row.id));
  return { items: rows.map((row) => ({ ...row, images: images[row.id] ?? [] })),
    total: totals[0]?.value ?? 0, page: filters.page, pageSize };
}

async function imagesByProduct(db: DB, ids: string[], includeDeleted = false) {
  if (ids.length === 0) return {};
  const rows = await db.select({ productId: productImages.productId, id: media.id, alt: media.alt, caption: media.caption, filename: media.filename, variants: media.variants })
    .from(productImages).innerJoin(media, eq(media.id, productImages.mediaId))
    .where(and(inArray(productImages.productId, ids), includeDeleted ? undefined : isNull(media.deletedAt)))
    .orderBy(asc(productImages.sortOrder), asc(media.id));
  return Object.groupBy(rows.map(({ id, alt, caption, filename, variants, productId }) => ({
    id, alt, caption, productId, ...imageSources(id, filename, variants),
  })), (row) => row.productId);
}

export async function getProduct(db: DB, value: string, admin = false) {
  const where = admin ? eq(products.id, value) : and(eq(products.slug, value), published(products));
  const [item] = await db.select({
    ...publicFields, categoryId: products.categoryId, brandId: products.brandId, status: products.status,
    category: categories.name, categorySlug: categories.slug, brand: brands.name, brandSlug: brands.slug,
  }).from(products)
    .leftJoin(categories, and(eq(categories.id, products.categoryId), admin ? undefined : published(categories)))
    .leftJoin(brands, and(eq(brands.id, products.brandId), admin ? undefined : published(brands)))
    .where(and(where, isNull(products.deletedAt))).limit(1);
  if (!item) return null;
  const [variantRows, imageRows] = await Promise.all([
    db.select({ id: productVariants.id, sku: productVariants.sku, name: productVariants.name, availability: productVariants.availability })
      .from(productVariants).where(eq(productVariants.productId, item.id)).orderBy(asc(productVariants.sku)),
    imagesByProduct(db, [item.id]),
  ]);
  return { ...item, variants: variantRows, images: imageRows[item.id] ?? [] };
}

export async function saveProduct(db: DB, input: ProductInput, userId: string, id?: string) {
  const productId = id ?? crypto.randomUUID();
  const now = new Date().toISOString();
  const { mediaIds, variants, ...fields } = input;
  const [existing] = id ? await db.select({ publishedAt: products.publishedAt, slug: products.slug }).from(products)
    .where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1) : [];
  if (id && !existing) throw new HttpError(404, 'ไม่พบสินค้า');
  if (mediaIds.length) {
    const rows = await db.select({ id: media.id }).from(media).where(and(inArray(media.id, mediaIds), isNull(media.deletedAt)));
    if (rows.length !== mediaIds.length) throw new HttpError(400, 'พบรูปที่ไม่พร้อมใช้งาน');
  }
  for (const [value, table] of [[input.categoryId, categories], [input.brandId, brands]] as const) {
    if (value && !(await db.select({ id: table.id }).from(table).where(and(eq(table.id, value), isNull(table.deletedAt))).limit(1)).length) {
      throw new HttpError(400, 'หมวดหมู่หรือแบรนด์ไม่พร้อมใช้งาน');
    }
  }
  const values = { ...fields, updatedAt: now, publishedAt: fields.status === 'published' ? existing?.publishedAt ?? now : existing?.publishedAt };
  const write = id
    ? db.update(products).set(values).where(eq(products.id, id))
    : db.insert(products).values({ id: productId, ...values });
  const previous = existing?.publishedAt && existing.slug !== fields.slug ? existing.slug : null;
  await db.batch([
    write,
    db.delete(productImages).where(eq(productImages.productId, productId)),
    db.delete(productVariants).where(eq(productVariants.productId, productId)),
    ...mediaIds.map((mediaId, sortOrder) => db.insert(productImages).values({ productId, mediaId, sortOrder })),
    ...variants.map((variant) => db.insert(productVariants).values({ ...variant, id: crypto.randomUUID(), productId })),
    ...(previous ? slugRedirects(db, '/products/', previous, fields.slug) : []),
    audit(db, userId, id ? 'update' : 'create', 'products', productId),
  ]);
  return productId;
}

export async function bulkProducts(db: DB, input: { ids: string[]; status?: 'draft' | 'published' | 'archived';
  availability?: 'available' | 'unavailable' | 'on-request'; featured?: boolean; remove?: boolean }, userId: string) {
  const { ids, status, availability, featured, remove } = input;
  const criteria = inArray(products.id, ids);
  const rows = await db.select({ id: products.id }).from(products).where(and(criteria, isNull(products.deletedAt)));
  if (rows.length !== ids.length) throw new HttpError(404, 'มีสินค้าที่ถูกนำออกไปแล้ว กรุณาโหลดรายการอีกครั้ง');
  const now = new Date().toISOString();
  const [changed] = await db.batch([
    db.update(products).set({ updatedAt: now, status: remove ? 'archived' : status, availability, featured,
      deletedAt: remove ? now : undefined, publishedAt: status === 'published' ? sql`coalesce(${products.publishedAt}, ${now})` : undefined,
    }).where(criteria).returning({ id: products.id }),
    ...ids.map((id) => audit(db, userId, remove ? 'archive' : 'bulk-update', 'products', id)),
  ]);
  return { count: changed.length };
}

export async function hideProduct(db: DB, id: string, userId: string) {
  const now = new Date().toISOString();
  const [result] = await db.batch([
    db.update(products).set({ deletedAt: now, updatedAt: now, status: 'archived' })
      .where(and(eq(products.id, id), isNull(products.deletedAt))).returning({ id: products.id }),
    audit(db, userId, 'archive', 'products', id),
  ]);
  if (!result.length) throw new HttpError(404, 'ไม่พบสินค้า');
}

export async function manageVariant(db: DB, productId: string, userId: string, input: VariantInput | null, id?: string) {
  const [parent] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, productId), isNull(products.deletedAt))).limit(1);
  if (!parent) throw new HttpError(404, 'ไม่พบสินค้า');
  const variantId = id ?? crypto.randomUUID();
  const match = and(eq(productVariants.id, variantId), eq(productVariants.productId, productId));
  const action = !input ? 'delete' : id ? 'update' : 'create';
  const edit = !input ? db.delete(productVariants).where(match).returning({ id: productVariants.id })
    : id ? db.update(productVariants).set(input).where(match).returning({ id: productVariants.id })
      : db.insert(productVariants).values({ ...input, id: variantId, productId }).returning({ id: productVariants.id });
  const [rows] = await db.batch([edit, audit(db, userId, action, 'product-variants', variantId)]);
  if (!rows.length) throw new HttpError(404, 'ไม่พบตัวเลือกสินค้า');
  return variantId;
}
