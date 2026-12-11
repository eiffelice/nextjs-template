import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import { articles, banners, brands, categories, media, pages, productImages, products, redirects } from '../../database/schema';
import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { parseMenu } from '../lib/site';
import { imageSources } from '../lib/image';
import { published } from './catalog';
import { getSettings, getSiteAvailability } from './content';
import type { DB } from './db';
import { normalizePublicPath, reservedSlugs } from './redirects';

const collections = { products, categories, brands, articles, pages };
const prefixes = { products: '/products/', categories: '/category/', brands: '/brands/', articles: '/blog/', pages: '/' };
const kinds = Object.keys(collections) as Array<keyof typeof collections>;
const staticPages = ['/about', '/privacy', '/terms'];
const limit = 75;
export const xml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);
const heading = '<?xml version="1.0" encoding="UTF-8"?>';
const query = (kind: keyof typeof collections, origin: string, indexOnly: boolean) => {
  const table = collections[kind];
  return and(published(table), indexOnly ? eq(table.noindex, false) : undefined,
    indexOnly ? sql`(${table.canonicalUrl} = '' or ${table.canonicalUrl} like ${origin + '/%'})` : undefined);
};
const imagePath = (id: string) => '/images/' + id;

async function collect(db: DB, origin: string,
  kind: keyof typeof collections, page: number, indexed: boolean) {
  const table = collections[kind];
  const rows = await db.select({ id: table.id, slug: table.slug, name: table.name, description: table.description,
    seoTitle: table.seoTitle, seoDescription: table.seoDescription, canonicalUrl: table.canonicalUrl,
    mediaId: 'mediaId' in table ? table.mediaId : sql<string | null>`null`,
    noindex: table.noindex, updatedAt: table.updatedAt,
  }).from(table).where(query(kind, origin, indexed))
    .orderBy(asc(table.slug)).limit(limit).offset((page - 1) * limit);
  const filtered = rows.filter(({ slug }) => kind !== 'pages' || !reservedSlugs.has(slug)).map((row) => ({
    ...row, path: prefixes[kind] + encodeURIComponent(row.slug),
  })).filter((row) => !indexed || !row.canonicalUrl || row.canonicalUrl === new URL(row.path, origin).href);
  if (kind !== 'products' || !filtered.length) return filtered.map((row) => ({ ...row, images: row.mediaId ? [imagePath(row.mediaId)] : [] }));
  const attached = await db.select({ productId: productImages.productId, id: media.id, filename: media.filename, variants: media.variants }).from(productImages)
    .innerJoin(media, eq(media.id, productImages.mediaId))
    .where(and(inArray(productImages.productId, filtered.map(({ id }) => id)), isNull(media.deletedAt)))
    .orderBy(asc(productImages.sortOrder));
  const grouped = Object.groupBy(attached, ({ productId }) => productId);
  return filtered.map((row) => ({ ...row, images: (grouped[row.id] ?? []).map(({ id, filename, variants }) => imageSources(id, filename, variants).url) }));
}

export async function sitemap(db: DB, url: URL, imageOnly: boolean) {
  const [config, availability] = await Promise.all([getSettings(db), getSiteAvailability(db)]);
  if (!config.siteUrl || config.siteNoindex === 'on') return new Response(null, { status: 404 });
  const origin = new URL(config.siteUrl).origin;
  const path = imageOnly ? '/image-sitemap.xml' : '/sitemap.xml';
  const options = kinds.filter((kind) => areaEnabled(kind) && (kind !== 'categories' || availability.products));
  const activeKind = options.find((kind) => kind === url.searchParams.get('part'));
  const page = Number(url.searchParams.get('page') ?? 1);
  if (url.searchParams.has('part') && !activeKind || !Number.isInteger(page) || page < 1 || page > 2000) return new Response(null, { status: 404 });
  const totals = activeKind || url.searchParams.has('base') ? [] : await Promise.all(options.map(async (kind) => ({
    kind, count: (await db.select({ value: count() }).from(collections[kind]).where(query(kind, origin, true)))[0]?.value ?? 0,
  })));
  const response = (body: string) => new Response(heading + body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
  if (totals.some((entry) => entry.count > limit)) {
    const subpages = [path + '?base=1', ...totals.flatMap(({ kind, count }) =>
      Array.from({ length: Math.min(2000, Math.ceil(count / limit)) }, (_, i) => path + '?part=' + kind + '&page=' + (i + 1)))];
    return response('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      subpages.map((entry) => '<sitemap><loc>' + xml(new URL(entry, origin).href) + '</loc></sitemap>').join('') + '</sitemapindex>');
  }
  const groups = activeKind ? [activeKind] : url.searchParams.has('base') ? [] : options;
  const rows = (await Promise.all(groups.map((kind) => collect(db, origin, kind, page, true)))).flat();
  const urls = rows.map((row) => ({ path: row.path, images: row.images, updatedAt: row.updatedAt }));
  if (!activeKind) {
    const availableSections = [[availability.products, '/products'], [availability.brands, '/brands'], [availability.promotions, '/promotions'], [availability.articles, '/blog']] as const;
    const overrides = await db.select({ slug: pages.slug }).from(pages).where(and(published(pages), inArray(pages.slug, staticPages.map((p) => p.slice(1)))));
    const moved = await db.select({ source: redirects.source }).from(redirects).where(inArray(redirects.source, staticPages));
    const base = ['/', ...(areaEnabled('services') ? ['/services'] : []), '/contact', ...staticPages.filter((entry) =>
      !overrides.some(({ slug }) => '/' + slug === entry) && !moved.some(({ source }) => source === entry)),
    ...availableSections.filter(([visible]) => visible).map(([, entry]) => entry)];
    for (const path of base) urls.push({ path, updatedAt: '', images: path === '/' ? [config.socialMediaId ? imagePath(config.socialMediaId) : siteConfig.assets.hero] : [] });
  }
  return response('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' +
    urls.filter((entry) => !imageOnly || entry.images.length).map((entry) => '<url><loc>' + xml(new URL(entry.path, origin).href) + '</loc>' +
      (entry.updatedAt ? '<lastmod>' + xml(entry.updatedAt) + '</lastmod>' : '') +
      entry.images.map((image) => '<image:image><image:loc>' + xml(new URL(image, origin).href) + '</image:loc></image:image>').join('') + '</url>').join('') + '</urlset>');
}

export async function seoReport(db: DB) {
  const config = await getSettings(db);
  const origin = config.siteUrl || 'https://example.invalid';
  const [groups, redirectsRows, bannerRows, missingAlt] = await Promise.all([
    Promise.all(kinds.filter(areaEnabled).map((kind) => collect(db, origin, kind, 1, false))),
    db.select().from(redirects).limit(limit),
    db.select({ slug: banners.slug, link: banners.link }).from(banners).where(published(banners)).limit(limit),
    db.select({ id: media.id, name: media.name }).from(media).where(and(isNull(media.deletedAt), sql`trim(${media.alt}) = ''`)).limit(limit),
  ]);
  const rows = groups.flat();
  const pagesKnown = new Set(['/', '/services', '/contact', '/about', '/privacy', '/terms', '/search', '/products', '/blog', '/promotions', '/brands', ...rows.map(({ path }) => path)]);
  const aliases = new Map(redirectsRows.map(({ source, target }) => [source, target]));
  const targets = [...parseMenu(config.navigationLinks), ...parseMenu(config.footerLinks),
    ...redirectsRows.map(({ source, target }) => [target, source]), ...bannerRows.map(({ slug, link }) => [link, slug])];
  const brokenLinks = targets.flatMap(([href, label]) => {
    if (!href.startsWith('/')) return [];
    let path = normalizePublicPath(href.split(/[?#]/)[0]);
    const visited = new Set<string>();
    while (path && !pagesKnown.has(path) && aliases.has(path) && !visited.has(path)) {
      visited.add(path);
      path = aliases.get(path);
    }
    return path && pagesKnown.has(path) ? [] : [{ href, label }];
  });
  const duplicates = (getValue: (row: typeof rows[number]) => string) => {
    const groups = Object.groupBy(rows.filter((row) => !row.noindex), (row) => getValue(row).trim().toLocaleLowerCase(siteConfig.locale).replace(/\s+/g, ' '));
    return Object.entries(groups).filter(([value, matches]) => value && (matches?.length ?? 0) > 1)
      .map(([value, matches]) => ({ value, paths: matches!.map(({ path }) => path) }));
  };
  return { count: rows.length, limit, brokenLinks, missingAlt,
    missingImages: rows.filter(({ images }) => !images.length).map(({ path }) => path),
    titles: duplicates((row) => row.seoTitle || row.name + ' | ' + config.name),
    descriptions: duplicates((row) => row.seoDescription || row.description.slice(0, 160) || row.name + ' | ' + config.name),
  };
}
