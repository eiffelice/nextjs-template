import { and, desc, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { articles, articleCategories, banners, brands, categories, media, pages, products, productImages, promotions, reviews, services, settings, type MediaVariant } from '../../database/schema';
import { hasExif, imageDimensions } from '../lib/image';
import { activePromotion, published } from './catalog';
import type { Bindings, DB } from './db';
import { audit, HttpError } from './shared';

export const imageLimit = 10 * 1024 * 1024;
export const uploadLimit = imageLimit + 8 * 1024 * 1024 + 65536;
export const maxImageBytes = (env: Bindings) => {
  const value = Number(env.MEDIA_MAX_MB);
  return (Number.isInteger(value) && value >= 1 && value <= 10 ? value : 10) * 1024 * 1024;
};

function inspect(file: File, limit: number, buffer: ArrayBuffer) {
  if (!file.size || file.size > limit) throw new HttpError(413, 'รูปมีขนาดเกินกำหนด');
  const dimensions = imageDimensions(new Uint8Array(buffer));
  if (!dimensions || file.type !== dimensions.type) throw new HttpError(415, 'ประเภทหรือรูปแบบไฟล์ภาพไม่ถูกต้อง');
  if (!dimensions.width || !dimensions.height || Math.max(dimensions.width, dimensions.height) > 12000 ||
    dimensions.width * dimensions.height > 48000000) throw new HttpError(400, 'ความละเอียดภาพเกินกำหนดหรือไม่ถูกต้อง');
  return dimensions;
}
const digest = async (bytes: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  (byte) => byte.toString(16).padStart(2, '0')).join('');
const previewUrl = (id: string) => '/images/' + id + '?preview=1';

export async function listMedia(db: DB, page: number, query?: string) {
  const rows = await db.select({ id: media.id, name: media.name, filename: media.filename, alt: media.alt, caption: media.caption,
    type: media.type, size: media.size, width: media.width, height: media.height })
    .from(media).where(and(isNull(media.deletedAt), query ? sql`instr(lower(${media.name} || ' ' || ${media.alt} || ' ' || ${media.caption}), lower(${query})) > 0` : undefined))
    .orderBy(desc(media.createdAt), desc(media.id)).limit(50).offset((page - 1) * 50);
  return rows.map((row) => ({ ...row, url: previewUrl(row.id) }));
}

export async function uploadMedia(db: DB, env: Bindings, file: File, optimized: File[], alt: string, caption: string, userId: string) {
  if (!optimized.length) throw new HttpError(400, 'กรุณาอัปโหลดพร้อมรูปที่ผ่านการบีบอัดจากหลังบ้าน');
  if (file.size > maxImageBytes(env) || optimized.length > 4 || optimized.reduce((size, item) => size + item.size, 0) > 8 * 1024 * 1024) {
    throw new HttpError(413, 'รูปหรือภาพย่อมีขนาดเกินกำหนด');
  }
  const bucket = env.MEDIA;
  const original = await file.arrayBuffer();
  const { width, height, type } = inspect(file, maxImageBytes(env), original);
  const mediaHash = await digest(await optimized.at(-1)!.arrayBuffer());
  const findDuplicate = async () => (await db.select({ id: media.id }).from(media)
    .where(and(eq(media.hash, mediaHash), isNull(media.deletedAt))).limit(1))[0];
  const duplicate = await findDuplicate();
  if (duplicate) return { ...duplicate, url: previewUrl(duplicate.id), duplicate: true };

  const id = crypto.randomUUID();
  const key = 'originals/' + id;
  const filename = file.name.replace(/\.[^.]*$/, '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 64) || 'image';
  const variants: MediaVariant[] = [];
  const written = [key];
  try {
    await bucket.put(key, original, { httpMetadata: { contentType: type } });
    for (const item of optimized) {
      const bytes = await item.arrayBuffer();
      const image = inspect(item, 4 * 1024 * 1024, bytes);
      const fitsOriginal = image.width <= width && image.height <= height || image.width <= height && image.height <= width;
      if (!fitsOriginal || image.width > 1920 || variants.some((variant) => variant.width === image.width) ||
          !['image/webp', 'image/png'].includes(image.type) || hasExif(new Uint8Array(bytes), image.type)) {
        throw new HttpError(400, 'ขนาดหรือข้อมูลกำกับภาพย่อไม่ถูกต้อง');
      }
      const version = await digest(bytes);
      const variantKey = 'optimized/' + id + '/' + image.width + '-' + version;
      written.push(variantKey);
      await bucket.put(variantKey, bytes, { httpMetadata: { contentType: image.type } });
      variants.push({ ...image, hash: version, key: variantKey });
    }
    variants.sort((a, b) => a.width - b.width);
    await db.batch([
      db.insert(media).values({ id, key, name: file.name.slice(0, 200), filename, alt, caption, type, size: file.size,
        width, height, hash: mediaHash, variants }),
      audit(db, userId, 'create', 'media', id),
    ]);
  } catch (error) {
    await bucket.delete(written);
    const existing = await findDuplicate();
    if (existing) return { ...existing, url: previewUrl(existing.id), duplicate: true };
    throw error;
  }
  return { id, url: previewUrl(id), duplicate: false };
}

const contentTables = Object.entries({ articles, 'article-categories': articleCategories, banners, brands, categories, pages, promotions, reviews, services });
async function canPublish(db: DB, id: string) {
  const [result] = await db.select({
    id: media.id,
  }).from(media).where(and(eq(media.id, id), or(
    sql`exists (select 1 from product_images i join products p on p.id = i.productId where i.mediaId = ${media.id} and p.deletedAt is null and p.status = 'published')`,
    sql`exists (select 1 from settings s where s.key in ('logoMediaId', 'socialMediaId') and json_extract(s.value, '$') = ${media.id})`,
    ...contentTables.filter(([, table]) => table !== articleCategories).map(([, table]) => sql`exists (
      select 1 from ${table} where ${table.mediaId} = ${media.id} and ${and(
        table === promotions ? activePromotion() : published(table),
        table === reviews ? eq(reviews.consent, true) : undefined,
      )}
    )`),
  ))).limit(1);
  return Boolean(result);
}

export async function mediaReferences(db: DB, id: string) {
  const tables = contentTables;
  const [product, site, ...content] = await db.batch([
    db.select({ id: productImages.productId }).from(productImages).innerJoin(products, eq(productImages.productId, products.id))
      .where(and(eq(productImages.mediaId, id), isNull(products.deletedAt))).limit(25),
    db.select({ id: settings.key }).from(settings).where(and(or(eq(settings.key, 'logoMediaId'), eq(settings.key, 'socialMediaId')), eq(settings.value, id))).limit(1),
    ...tables.map(([, table]) => db.select({ id: table.id }).from(table)
      .where(and(eq(table.mediaId, id), isNull(table.deletedAt))).limit(25)),
  ]);
  const names = ['products', 'settings', ...tables.map(([name]) => name)];
  return [product, site, ...content].flatMap((rows, index) => rows.map(({ id }) => ({ resource: names[index], id })));
}

export async function deleteMedia(db: DB, id: string, userId: string) {
  if ((await mediaReferences(db, id)).length) throw new HttpError(409, 'รูปนี้ยังถูกใช้งาน');
  const [result] = await db.batch([
    db.update(media).set({ deletedAt: new Date().toISOString(), hash: null }).where(and(eq(media.id, id), isNull(media.deletedAt))).returning({ id: media.id }),
    audit(db, userId, 'archive', 'media', id),
  ]);
  if (!result.length) throw new HttpError(404, 'ไม่พบรูปภาพ');
}

export async function orphanMedia(db: DB) {
  const grace = new Date(Date.now() - 30 * 86400000).toISOString();
  const conditions = contentTables.map(([, table]) => sql`not exists (
    select 1 from ${table} where ${table.mediaId} = ${media.id} and ${table.deletedAt} is null
  )`);
  return db.select({ id: media.id, name: media.name, createdAt: media.createdAt }).from(media)
    .where(and(isNull(media.deletedAt), lt(media.createdAt, grace), ...conditions,
      sql`not exists (select 1 from product_images i join products p on p.id = i.productId where i.mediaId = ${media.id} and p.deletedAt is null)`,
      sql`not exists (select 1 from settings s where s.key in ('logoMediaId', 'socialMediaId') and json_extract(s.value, '$') = ${media.id})`,
    )).orderBy(media.createdAt).limit(25);
}

export async function cleanupMedia(db: DB, bucket: R2Bucket, userId: string) {
  const grace = new Date(Date.now() - 30 * 86400000).toISOString();
  const rows = await db.select().from(media)
    .where(and(isNotNull(media.deletedAt), lt(media.deletedAt, grace), isNull(media.purgedAt))).limit(10);
  for (const row of rows) {
    await bucket.delete([row.key, ...row.variants.map(({ key }) => key)]);
    await db.batch([
      db.update(media).set({ purgedAt: new Date().toISOString() }).where(eq(media.id, row.id)),
      audit(db, userId, 'purge', 'media', row.id),
    ]);
  }
  return { purged: rows.length };
}

export async function serveImage(db: DB, bucket: R2Bucket, id: string, isPreview: boolean, request = new Request('http://localhost/images/' + id), name?: string, defer?: (task: Promise<unknown>) => void) {
  const [row] = await db.select().from(media).where(and(eq(media.id, id), isNull(media.deletedAt))).limit(1);
  if (!row || !isPreview && !await canPublish(db, id)) return new Response(null, { status: 404 });
  if (name && name !== row.filename + '.' + (row.variants.at(-1)?.type ?? row.type).split('/')[1]) return new Response(null, { status: 404 });
  const url = new URL(request.url);
  const variant = row.variants.find((item) => item.width === Number(url.searchParams.get('w'))) ?? row.variants.at(-1);
  const selected = isPreview && url.searchParams.has('original') ? undefined : variant;
  if (url.searchParams.has('v') && selected?.hash !== url.searchParams.get('v')) return new Response(null, { status: 404 });
  const key = selected?.key ?? row.key;
  const etag = selected ? '"' + selected.hash + '"' : undefined;
  const headers = new Headers({
    'Content-Type': selected?.type ?? row.type,
    'Cache-Control': isPreview ? 'private, no-store' : 'public, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });
  if (isPreview) headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (etag) headers.set('ETag', etag);
  if (!isPreview && etag && request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
  const cacheKey = selected && !isPreview ? new Request(new URL('/_media-cache/' + id + '/' + selected.hash, url.origin)) : undefined;
  const cache = cacheKey && url.protocol === 'https:' ? (caches as CacheStorage & { default?: Cache }).default : undefined;
  if (cache && cacheKey) {
    const cached = await cache.match(cacheKey).catch(() => undefined);
    if (cached) {
      const length = cached.headers.get('Content-Length');
      if (length) headers.set('Content-Length', length);
      return new Response(cached.body, { headers });
    }
  }
  const item = await bucket.get(key);
  if (!item) return new Response(null, { status: 404 });
  headers.set('Content-Length', String(item.size));
  if (!etag) headers.set('ETag', item.httpEtag);
  const response = new Response(item.body as unknown as ReadableStream, { headers });
  if (cache && cacheKey && defer) {
    const cached = response.clone();
    const cacheHeaders = new Headers(cached.headers);
    cacheHeaders.set('Cache-Control', 'public, max-age=86400');
    defer(cache.put(cacheKey, new Response(cached.body, { headers: cacheHeaders })).catch(() => undefined));
  }
  return response;
}
