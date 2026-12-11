import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

const id = () => text().primaryKey();
const timestamp = () => text().notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);
const lifecycle = () => ({
  status: text({ enum: ['draft', 'published', 'archived'] }).notNull().default('draft'),
  createdAt: timestamp(), updatedAt: timestamp(), publishedAt: text(), deletedAt: text(),
});

export const users = sqliteTable('users', {
  id: id(), email: text().notNull().unique(), name: text().notNull(), passwordHash: text().notNull(),
  active: integer({ mode: 'boolean' }).notNull().default(true), createdAt: timestamp(),
});
export const roles = sqliteTable('roles', { name: text({ enum: ['SUPER_ADMIN', 'ADMIN', 'EDITOR'] }).primaryKey() });
export const userRoles = sqliteTable('user_roles', {
  userId: text().notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text({ enum: ['SUPER_ADMIN', 'ADMIN', 'EDITOR'] }).notNull().references(() => roles.name),
}, (t) => [primaryKey({ columns: [t.userId, t.role] })]);
export const sessions = sqliteTable('sessions', {
  id: id(), userId: text().notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer().notNull(), createdAt: timestamp(),
}, (t) => [index('sessions_user').on(t.userId), index('sessions_expiry').on(t.expiresAt)]);
export const rateLimits = sqliteTable('rate_limits', {
  id: id(), window: integer().notNull(), count: integer().notNull(),
}, (t) => [index('rate_limits_window').on(t.window)]);

const seoFields = () => ({
  canonicalUrl: text().notNull().default(''), noindex: integer({ mode: 'boolean' }).notNull().default(false),
});
const contentFields = () => ({
  id: id(), name: text().notNull(), slug: text().notNull().unique(), description: text().notNull().default(''),
  sortOrder: integer().notNull().default(0), seoTitle: text().notNull().default(''), seoDescription: text().notNull().default(''),
  mediaId: text().references(() => media.id), ...seoFields(), ...lifecycle(),
});
export type MediaVariant = { key: string; width: number; height: number; type: string; hash: string };
export const media = sqliteTable('media', {
  id: id(), key: text().notNull().unique(), name: text().notNull(), alt: text().notNull(),
  type: text().notNull(), size: integer().notNull(), createdAt: timestamp(), deletedAt: text(),
  caption: text().notNull().default(''), filename: text().notNull().default(''),
  width: integer(), height: integer(), hash: text().unique(), purgedAt: text(),
  variants: text({ mode: 'json' }).$type<MediaVariant[]>().notNull().default(sql`'[]'`),
});
export const categories = sqliteTable('categories', contentFields());
export const brands = sqliteTable('brands', contentFields());
export const articleCategories = sqliteTable('article_categories', contentFields());
export const articles = sqliteTable('articles', {
  ...contentFields(), articleCategoryId: text().references(() => articleCategories.id),
});
export const promotions = sqliteTable('promotions', { ...contentFields(), startsAt: text(), endsAt: text() });
export const banners = sqliteTable('banners', { ...contentFields(), link: text().notNull().default('') });
export const services = sqliteTable('services', contentFields());
export const reviews = sqliteTable('reviews', {
  ...contentFields(), consent: integer({ mode: 'boolean' }).notNull().default(false),
});
export const pages = sqliteTable('pages', contentFields());
export type ProductAttribute = { label: string; value: string };
export const products = sqliteTable('products', {
  id: id(), sku: text().notNull().unique(), slug: text().notNull().unique(), name: text().notNull(),
  categoryId: text().references(() => categories.id), brandId: text().references(() => brands.id),
  model: text().notNull().default(''), description: text().notNull().default(''), shortDescription: text().notNull().default(''),
  regularPrice: integer(), salePrice: integer(), currency: text().notNull().default('THB'),
  attributes: text({ mode: 'json' }).$type<ProductAttribute[]>().notNull().default(sql`'[]'`),
  availability: text({ enum: ['available', 'unavailable', 'on-request'] }).notNull().default('on-request'),
  featured: integer({ mode: 'boolean' }).notNull().default(false),
  seoTitle: text().notNull().default(''), seoDescription: text().notNull().default(''), ...seoFields(), ...lifecycle(),
}, (t) => [
  index('catalog_published').on(t.status, t.deletedAt, t.publishedAt),
  index('catalog_category').on(t.categoryId), index('catalog_brand').on(t.brandId),
  check('product_price', sql`(${t.regularPrice} is null or ${t.regularPrice} >= 0) and (${t.salePrice} is null or (${t.regularPrice} is not null and ${t.salePrice} between 0 and ${t.regularPrice}))`),
]);
export const productVariants = sqliteTable('product_variants', {
  id: id(), productId: text().notNull().references(() => products.id, { onDelete: 'cascade' }),
  sku: text().notNull().unique(), name: text().notNull(),
  availability: text({ enum: ['available', 'unavailable', 'on-request'] }).notNull().default('on-request'),
}, (t) => [index('product_variants_product').on(t.productId)]);
export const productImages = sqliteTable('product_images', {
  productId: text().notNull().references(() => products.id, { onDelete: 'cascade' }),
  mediaId: text().notNull().references(() => media.id), sortOrder: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.productId, t.mediaId] }), index('product_images_media').on(t.mediaId)]);
export const promotionProducts = sqliteTable('promotion_products', {
  promotionId: text().notNull().references(() => promotions.id, { onDelete: 'cascade' }),
  productId: text().notNull().references(() => products.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.promotionId, t.productId] }), index('promotion_products_product').on(t.productId)]);
export const settings = sqliteTable('settings', {
  key: text().primaryKey(), value: text({ mode: 'json' }).$type<unknown>().notNull(), updatedAt: timestamp(),
});
export const redirects = sqliteTable('redirects', { source: text().primaryKey(), target: text().notNull() });
export const auditLogs = sqliteTable('audit_logs', {
  id: id(), userId: text().references(() => users.id), action: text().notNull(),
  resource: text().notNull(), resourceId: text().notNull(), createdAt: timestamp(),
}, (t) => [index('audit_created').on(t.createdAt)]);
