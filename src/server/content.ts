import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { articleCategories, articles, banners, brands, categories, media, pages, products, promotionProducts, promotions, reviews, services, settings } from '../../database/schema';
import { areaEnabled } from '../config/modules';
import { homeSections, parseMenu, siteDefaults, type SiteSettings } from '../lib/site';
import { contentInput, promotionInput, slug } from '../schemas/catalog';
import { activePromotion, published } from './catalog';
import type { DB } from './db';
import { audit, HttpError } from './shared';
import { contentPrefix, normalizePublicPath, reservedSlugs, slugRedirects } from './redirects';

export const contentTables = {
  categories, brands, articles, promotions, banners, services, reviews, pages, 'article-categories': articleCategories,
};
export type ContentKind = keyof typeof contentTables;
export const isContentKind = (value: string): value is ContentKind => Object.hasOwn(contentTables, value);

/** Which optional sections currently have something to show to visitors. */
export async function getSiteAvailability(db: DB) {
  const [catalog, active, publishedArticles, publishedBrands] = await db.batch([
    db.select({ id: products.id }).from(products).where(published(products)).limit(1),
    db.select({ id: promotions.id }).from(promotions).where(activePromotion()).limit(1),
    db.select({ id: articles.id }).from(articles).where(published(articles)).limit(1),
    db.select({ id: brands.id }).from(brands).where(published(brands)).limit(1),
  ]);
  return {
    products: areaEnabled('products') && !!catalog.length, promotions: areaEnabled('promotions') && !!active.length,
    articles: areaEnabled('articles') && !!publishedArticles.length, brands: areaEnabled('brands') && !!publishedBrands.length,
  };
}

export type SiteAvailability = Awaited<ReturnType<typeof getSiteAvailability>>;

export async function listContent(db: DB, kind: ContentKind, options: { admin?: boolean; slug?: string; limit?: number; offset?: number } = {}) {
  const table = contentTables[kind];
  const criteria = [options.admin ? undefined : published(table), isNull(table.deletedAt),
    options.slug ? eq(table.slug, options.slug) : undefined];
  if (!options.admin && kind === 'promotions') criteria.push(activePromotion());
  if (!options.admin && kind === 'reviews') criteria.push(eq(reviews.consent, true));
  return db.select().from(table).where(and(...criteria))
    .orderBy(asc(table.sortOrder), desc(table.publishedAt), asc(table.slug)).limit(options.limit ?? 100).offset(options.offset ?? 0);
}

export async function saveContent(db: DB, kind: ContentKind, raw: unknown, userId: string, id?: string) {
  const table = contentTables[kind];
  const now = new Date().toISOString();
  const base = contentInput.parse(raw);
  if (kind === 'pages' && reservedSlugs.has(base.slug)) {
    throw new HttpError(409, 'เส้นทางนี้ถูกใช้โดยหน้าหลักของเว็บไซต์');
  }
  const [existing] = id ? await db.select({ publishedAt: table.publishedAt, slug: table.slug }).from(table)
    .where(and(eq(table.id, id), isNull(table.deletedAt))).limit(1) : [];
  if (id && !existing) throw new HttpError(404, 'ไม่พบรายการ');
  if (base.mediaId && !(await db.select({ id: media.id }).from(media).where(and(eq(media.id, base.mediaId), isNull(media.deletedAt))).limit(1)).length) {
    throw new HttpError(400, 'ไม่พบรูปภาพ');
  }
  const key = id ?? crypto.randomUUID();
  const extra: Record<string, unknown> = {};
  let productIds: string[] = [];
  if (kind === 'promotions') {
    const selected = promotionInput.parse(raw);
    Object.assign(extra, { startsAt: selected.startsAt, endsAt: selected.endsAt });
    productIds = [...new Set(selected.productIds)];
    if (productIds.length && (await db.select({ id: products.id }).from(products)
      .where(and(inArray(products.id, productIds), isNull(products.deletedAt)))).length !== productIds.length) {
      throw new HttpError(400, 'ไม่พบสินค้าที่ระบุ');
    }
  }
  if (kind === 'reviews') {
    const { consent } = z.object({ consent: z.boolean().default(false) }).parse(raw);
    if (base.status === 'published' && !consent) throw new HttpError(400, 'ยืนยันการอนุญาตให้เผยแพร่รีวิวก่อน');
    extra.consent = consent;
  }
  if (kind === 'articles') {
    const { articleCategoryId } = z.object({ articleCategoryId: z.string().max(100).nullable().default(null) }).parse(raw);
    if (articleCategoryId && !(await db.select({ id: articleCategories.id }).from(articleCategories)
      .where(and(eq(articleCategories.id, articleCategoryId), isNull(articleCategories.deletedAt))).limit(1)).length) {
      throw new HttpError(400, 'ไม่พบหมวดหมู่บทความ');
    }
    extra.articleCategoryId = articleCategoryId;
  }
  if (kind === 'banners') {
    const { link } = z.object({ link: z.string().max(500).refine((value) => !value || /^\/(?![\\/])[^\\]*$/.test(value) || /^https:\/\//i.test(value) && URL.canParse(value)).default('') }).parse(raw);
    extra.link = link;
  }
  const values = { ...base, ...extra, updatedAt: now, publishedAt: base.status === 'published' ? existing?.publishedAt ?? now : existing?.publishedAt };
  await db.batch([
    id ? db.update(table).set(values).where(eq(table.id, id)) : db.insert(table).values({ id: key, ...values }),
    ...(kind === 'promotions' ? [
      db.delete(promotionProducts).where(eq(promotionProducts.promotionId, key)),
      ...productIds.map((productId) => db.insert(promotionProducts).values({ promotionId: key, productId })),
    ] : []),
    ...(contentPrefix[kind] && existing?.publishedAt && existing.slug !== base.slug ? slugRedirects(db, contentPrefix[kind], existing.slug, base.slug) : []),
    audit(db, userId, id ? 'update' : 'create', kind, key),
  ]);
  return key;
}

export async function archiveContent(db: DB, kind: ContentKind, id: string, userId: string) {
  const table = contentTables[kind];
  const now = new Date().toISOString();
  const [rows] = await db.batch([
    db.update(table).set({ deletedAt: now, updatedAt: now, status: 'archived' }).where(and(eq(table.id, id), isNull(table.deletedAt))).returning({ id: table.id }),
    audit(db, userId, 'archive', kind, id),
  ]);
  if (!rows.length) throw new HttpError(404, 'ไม่พบรายการ');
}

const settingKeys = Object.keys(siteDefaults) as Array<keyof SiteSettings>;
const https = z.url({ protocol: /^https$/ }).or(z.literal(''));
const siteOrigin = https.refine((value) => !value || URL.canParse(value) && new URL(value).pathname === '/' && !new URL(value).search && !new URL(value).hash);
const embed = https.refine((value) => !value || URL.canParse(value) && ['www.google.com', 'maps.google.com'].includes(new URL(value).hostname) && new URL(value).pathname === '/maps/embed');
const coordinate = (limit: number) => z.string().refine((v) => v === '' || /^-?\d+(?:\.\d+)?$/.test(v) && Math.abs(Number(v)) <= limit);
const menu = z.string().trim().max(1500).refine((value) => {
  const links = parseMenu(value);
  return links.length <= 12 && new Set(links.map(([href]) => href)).size === links.length &&
    links.every(([href, label]) => label.length > 0 && label.length <= 80 && (href === '/' || !!normalizePublicPath(href)));
});
const phoneNumber = z.string().regex(/^\+?[\d\s()-]{7,24}$/).or(z.literal(''));
export const settingsShape = z.object({
  ...Object.fromEntries(settingKeys.map((key) => [key, z.string().trim().max(1500)])) as Record<keyof SiteSettings, z.ZodString>,
  facebookUrl: https, messengerUrl: https, lineUrl: https, mapsUrl: https, businessProfileUrl: https,
  navigationLinks: menu, footerLinks: menu, siteNoindex: z.enum(['off', 'on']), maintenance: z.enum(['off', 'on']),
  googleVerification: z.string().regex(/^[\w-]{0,128}$/), socialMediaId: slug.or(z.literal('')),
  embedUrl: embed, siteUrl: siteOrigin, logoMediaId: slug.or(z.literal('')),
  latitude: coordinate(90), longitude: coordinate(180),
  webAnalyticsToken: z.string().regex(/^[a-f0-9]{32}$/i).or(z.literal('')),
  homeOrder: z.string().refine((value) => !value || value.split(',').every((item) => (homeSections as readonly string[]).includes(item)) && new Set(value.split(',')).size === value.split(',').length),
  name: z.string().trim().min(1).max(100), homeTitle: z.string().trim().min(1).max(160),
  email: z.email().or(z.literal('')), phone: phoneNumber, alternatePhone: phoneNumber,
});

export async function getSettings(db: DB): Promise<SiteSettings> {
  const rows = await db.select().from(settings).where(inArray(settings.key, settingKeys));
  const merged = { ...siteDefaults };
  for (const row of rows) {
    if (Object.hasOwn(merged, row.key) && typeof row.value === 'string') merged[row.key as keyof SiteSettings] = row.value;
  }
  return merged;
}

export async function saveSettings(db: DB, raw: unknown, userId: string) {
  const input = settingsShape.partial().parse(raw);
  const mediaIds = [...new Set([input.logoMediaId, input.socialMediaId].filter((id): id is string => !!id))];
  if (mediaIds.length && (await db.select({ id: media.id }).from(media)
    .where(and(inArray(media.id, mediaIds), isNull(media.deletedAt)))).length !== mediaIds.length) {
    throw new HttpError(400, 'ไม่พบรูปภาพที่เลือก');
  }
  const now = new Date().toISOString();
  await db.batch([
    audit(db, userId, 'update', 'settings', 'public'),
    ...Object.entries(input).map(([key, value]) => db.insert(settings).values({ key, value, updatedAt: now })
      .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } })),
  ]);
}
