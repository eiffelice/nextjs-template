import { cache } from 'react';
import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { getProduct } from './catalog';
import { listContent, type ContentKind } from './content';
import type { PageMeta } from './metadata';
import { requestOrigin, siteData } from './page-data';
import { redirectFor } from './redirects';
import { runtime } from './runtime';
import { breadcrumbs, organization } from './seo';

const { labels, defaults, currency } = siteConfig;
const collections = {
  brands: [labels.brands, 'brands'], services: [labels.services, 'services'],
  promotions: [labels.promotions, 'promotions'], blog: [labels.articles, 'articles'],
} as const;
const standardPages: Record<string, [string, string]> = {
  about: ['เกี่ยวกับเรา', defaults.about], privacy: ['ความเป็นส่วนตัว', defaults.privacy], terms: ['ข้อกำหนดการใช้งาน', defaults.terms],
};

type Content = Awaited<ReturnType<typeof listContent>>;
export type PublicView = { title: string; description: string; root: string; path: string } & (
  | { kind: 'catalog'; category?: string; brand?: string }
  | { kind: 'product'; product: NonNullable<Awaited<ReturnType<typeof getProduct>>>; permalink: string }
  | { kind: 'content'; text: string; image?: string; imageAlt: string }
  | { kind: 'collection'; items: Content; page: number; hasNext: boolean }
  | { kind: 'contact' }
);
export type PublicRoute =
  | { redirect: string }
  | { missing: true }
  | { view: PublicView; meta: PageMeta; structured: Record<string, unknown>[] };

/**
 * Maps a public URL to what should be rendered. `joined` is the decoded path without the
 * leading slash and `search` the query string; both are strings so React can cache the call.
 */
export const resolvePublicRoute = cache(async (joined: string, search: string): Promise<PublicRoute> => {
  const { db } = runtime();
  const { config, availability } = await siteData();
  const segments = joined.split('/');
  const [root = '', slug, rest] = segments;
  const path = '/' + segments.map(encodeURIComponent).join('/');
  const origin = config.siteUrl || await requestOrigin();
  const query = new URLSearchParams(search);
  const enabled = areaEnabled(root);
  const structured: Record<string, unknown>[] = [];
  const meta: PageMeta = { path };
  const named = (name: string) => name + ' | ' + config.name;
  const imageAlt = async (id: string) => (await db.query.media.findFirst({ where: (table, { eq }) => eq(table.id, id) }))?.alt ?? '';
  let view: PublicView | undefined;

  if (!rest && root === 'products' && slug) {
    const product = enabled ? await getProduct(db, slug) : null;
    if (product) {
      const description = product.seoDescription || product.shortDescription || product.description.slice(0, 160) || named(product.name);
      view = { kind: 'product', product, permalink: new URL(path, origin).href, title: product.name, description, root, path };
      Object.assign(meta, { title: product.seoTitle, canonicalUrl: product.canonicalUrl, noindex: product.noindex, image: product.images[0]?.url });
      const actual = product.salePrice ?? product.regularPrice;
      structured.push({ '@type': 'Product', name: product.name, sku: product.sku, description,
        image: product.images.map((item) => new URL(item.url, origin).href),
        brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
        offers: actual !== null ? { '@type': 'Offer', price: actual / 100, priceCurrency: currency, url: new URL(path, origin).href,
          availability: product.availability === 'on-request' ? undefined : 'https://schema.org/' + (product.availability === 'available' ? 'InStock' : 'OutOfStock') } : undefined,
      });
    }
  } else if (!rest && slug && enabled && ['category', 'brands', 'blog'].includes(root)) {
    const table = ({ category: 'categories', brands: 'brands', blog: 'articles' } as const)[root as 'category' | 'brands' | 'blog'];
    const [item] = await listContent(db, table, { slug, limit: 1 });
    if (item) {
      const description = item.seoDescription || item.description.slice(0, 160) || named(item.name);
      const image = item.mediaId ? '/images/' + item.mediaId : undefined;
      Object.assign(meta, { title: item.seoTitle, canonicalUrl: item.canonicalUrl, noindex: item.noindex, image });
      if (root === 'blog') {
        meta.ogType = 'article';
        view = { kind: 'content', title: item.name, description, root, path, text: item.description, image, imageAlt: item.mediaId ? await imageAlt(item.mediaId) : '' };
        structured.push({ '@type': 'Article', headline: item.name, datePublished: item.publishedAt, dateModified: item.updatedAt,
          author: { '@type': 'Organization', name: config.name }, image: image ? new URL(image, origin).href : undefined });
      } else {
        view = { kind: 'catalog', title: item.name, description, root, path, ...(root === 'category' ? { category: slug } : { brand: slug }) };
      }
    }
  } else if (!slug) {
    if (enabled && (root === 'products' || root === 'search')) {
      view = { kind: 'catalog', root, path, title: root === 'products' ? labels.products : 'ค้นหา' + labels.products,
        description: root === 'products' ? 'รายการ' + labels.products + 'ทั้งหมดของ ' + config.name : 'ค้นหาจากชื่อ รุ่น หรือรหัส SKU' };
    } else if (root === 'contact') {
      view = { kind: 'contact', root, path, title: 'ติดต่อเรา', description: config.address || named('ติดต่อเรา') };
      structured.push(organization(config));
    } else if (enabled && Object.hasOwn(collections, root)) {
      const [title, table] = collections[root as keyof typeof collections];
      const input = Number(query.get('page') ?? '1');
      const page = Number.isInteger(input) && input > 0 && input <= 1000 ? input : 1;
      const items = await listContent(db, table as ContentKind, { limit: 13, offset: (page - 1) * 12 });
      view = { kind: 'collection', title, description: named(title), root, path, items: items.slice(0, 12), page, hasNext: items.length > 12 };
      meta.noindex = (root !== 'services' && !items.length) || page > 1;
    } else {
      const [page] = await listContent(db, 'pages', { slug: root, limit: 1 });
      const standard = Object.hasOwn(standardPages, root) ? standardPages[root] : undefined;
      // A published page wins over a redirect; a redirect wins over the built-in placeholder text.
      const target = !page && await redirectFor(db, path);
      if (target) return { redirect: target };
      if (page || standard) {
        const title = page?.name || standard![0];
        const text = page?.description || standard?.[1] || '';
        const image = page?.mediaId ? '/images/' + page.mediaId : undefined;
        view = { kind: 'content', title, description: page?.seoDescription || text.slice(0, 160) || named(title), root, path, text,
          image, imageAlt: page?.mediaId ? await imageAlt(page.mediaId) : '' };
        Object.assign(meta, { title: page?.seoTitle, canonicalUrl: page?.canonicalUrl, noindex: !!page?.noindex, image });
      }
    }
  }

  if (!view) {
    const target = await redirectFor(db, path);
    return target ? { redirect: target } : { missing: true };
  }
  const parent: [string, string] | undefined = !slug ? undefined
    : root === 'blog' ? [labels.articles, '/blog'] : root === 'brands' ? [labels.brands, '/brands'] : [labels.products, '/products'];
  structured.push(breadcrumbs(origin, ...(parent ? [parent] : []), [view.title, path]));
  meta.title ||= named(view.title);
  meta.description = view.description;
  meta.noindex ||= root === 'search' || (view.kind === 'catalog' && (!availability.products || query.size > 0));
  return { view, meta, structured };
});
