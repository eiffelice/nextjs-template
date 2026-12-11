import { and, count, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { articles, auditLogs, media, products, promotionProducts, promotions, rateLimits, redirects, sessions, userRoles, users } from '../../database/schema';
import { areaEnabled } from '../config/modules';
import { catalogQuery, productInput, variantInput } from '../schemas/catalog';
import { bootstrap, canAccess, enforceRateLimit, getSession, hashPassword, login, matchesSecret, sessionCookie, verifyPassword, type Role, type UserSession } from './auth';
import { listBackups, restoreSettings, snapshotSettings } from './backup';
import { activePromotion, bulkProducts, getProduct, hideProduct, listProducts, manageVariant, saveProduct } from './catalog';
import { archiveContent, getSettings, isContentKind, listContent, saveContent, saveSettings, type ContentKind } from './content';
import { exportProducts, previewProducts } from './csv';
import { seoReport } from './discovery';
import { database, type Bindings } from './db';
import { cleanupMedia, deleteMedia, listMedia, maxImageBytes, mediaReferences, orphanMedia, uploadLimit, uploadMedia } from './media';
import { audit, HttpError } from './shared';
import { publicPathInput, redirectInput, removeRedirect, saveRedirect } from './redirects';

type ApiEnv = { Bindings: Bindings; Variables: { requestId: string; user: UserSession } };
type APIContext = Context<ApiEnv>;
export const api = new Hono<ApiEnv>().basePath('/api/v1');
const connection = (c: APIContext) => database(c.env.DB);
const email = z.email().max(200).trim().toLowerCase();
const securePassword = z.string().min(15).max(128);
const credentials = z.object({ email, password: z.string().min(1).max(128) });
const identity = z.object({ email, name: z.string().trim().min(1).max(100), password: securePassword });
const roleSchema = z.enum(['SUPER_ADMIN', 'ADMIN', 'EDITOR']);
const page = (c: APIContext) => catalogQuery.parse({ page: c.req.query('page') }).page;
const result = (c: APIContext, data: unknown, status: 200 | 201 = 200) => c.json({ data, requestId: c.get('requestId') }, status);
const allowed = (c: APIContext, role: Role) => {
  if (!canAccess(c.get('user').role, role)) throw new HttpError(403, 'คุณไม่มีสิทธิ์ทำรายการนี้');
};
const allowContent = (c: APIContext, kind: ContentKind) =>
  allowed(c, ['articles', 'article-categories'].includes(kind) ? 'EDITOR' : 'ADMIN');
async function json(c: APIContext): Promise<unknown> {
  if (!c.req.header('Content-Type')?.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'ส่งข้อมูลเป็น JSON');
  try { return await c.req.json(); } catch { throw new HttpError(400, 'รูปแบบ JSON ไม่ถูกต้อง'); }
}
const peer = (c: APIContext) => c.req.header('CF-Connecting-IP') ?? 'local';

api.use('*', async (c, next) => {
  const id = crypto.randomUUID();
  c.set('requestId', id);
  c.header('X-Request-ID', id);
  c.header('Cache-Control', 'private, no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('Origin');
    if (!origin || origin !== new URL(c.req.url).origin) throw new HttpError(403, 'คำขอต้องมาจากเว็บไซต์เดียวกัน');
  }
  await next();
  if (c.res.status >= 500) console.error(JSON.stringify({ id, status: c.res.status, method: c.req.method }));
});
api.use('*', bodyLimit({ maxSize: uploadLimit, onError: () => { throw new HttpError(413, 'ไฟล์หรือข้อมูลใหญ่เกินกำหนด'); } }));
api.onError((error, c) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('X-Request-ID', c.get('requestId'));
  if (error instanceof HttpError) return c.json({ error: { message: error.message }, requestId: c.get('requestId') }, error.status);
  if (error instanceof z.ZodError) return c.json({ error: { message: 'ข้อมูลไม่ถูกต้อง', fields: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })) }, requestId: c.get('requestId') }, 400);
  if (/unique constraint/i.test(String(error.cause ?? error))) return c.json({ error: { message: 'SKU, slug หรืออีเมลซ้ำ' }, requestId: c.get('requestId') }, 409);
  if (/redirect_cycle/i.test(String(error.cause ?? error))) return c.json({ error: { message: 'เส้นทางเปลี่ยนหน้าวนกลับ' }, requestId: c.get('requestId') }, 409);
  if (/media_reference/i.test(String(error.cause ?? error))) return c.json({ error: { message: 'รูปไม่พร้อมใช้งานหรือยังถูกใช้งาน' }, requestId: c.get('requestId') }, 409);
  if (/archived_record/i.test(String(error.cause ?? error))) return c.json({ error: { message: 'รายการถูกเก็บถาวรแล้ว' }, requestId: c.get('requestId') }, 409);
  if (/last_super_admin/i.test(String(error.cause ?? error))) return c.json({ error: { message: 'ต้องมีบัญชีผู้ดูแลสูงสุดที่ใช้งานได้อย่างน้อยหนึ่งบัญชี' }, requestId: c.get('requestId') }, 409);
  console.error(JSON.stringify({ requestId: c.get('requestId'), error: error.name, frames: error.stack?.split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 4) }));
  return c.json({ error: { message: 'เกิดข้อผิดพลาดในระบบ' }, requestId: c.get('requestId') }, 500);
});
api.notFound((c) => c.json({ error: { message: 'ไม่พบเส้นทาง' }, requestId: c.get('requestId') }, 404));

api.get('/health', async (c) => {
  await Promise.all([c.env.DB.prepare('SELECT key FROM settings LIMIT 1').first(), c.env.MEDIA.head('healthcheck')]);
  return result(c, { status: 'ok' });
});
// Public catalog routes answer 404 when the product module is switched off.
for (const path of ['/products', '/products/*', '/search']) {
  api.use(path, async (_c, next) => {
    if (!areaEnabled('products')) throw new HttpError(404, 'ไม่พบเส้นทาง');
    await next();
  });
}
api.get('/products', async (c) => result(c, await listProducts(connection(c), catalogQuery.parse(c.req.query()))));
api.get('/search', async (c) => result(c, await listProducts(connection(c), catalogQuery.parse(c.req.query()))));
api.get('/products/:slug', async (c) => {
  const item = await getProduct(connection(c), c.req.param('slug'));
  if (!item) throw new HttpError(404, 'ไม่พบสินค้า');
  return result(c, item);
});
for (const kind of (['categories', 'brands', 'articles', 'promotions', 'services'] as const).filter(areaEnabled)) {
  api.get('/' + kind, async (c) => result(c, await listContent(connection(c), kind, { limit: 24, offset: (page(c) - 1) * 24 })));
}
api.get('/settings/public', async (c) => {
  const config: Partial<Awaited<ReturnType<typeof getSettings>>> = await getSettings(connection(c));
  delete config.alternatePhone;
  delete config.email;
  return result(c, config);
});

api.post('/auth/bootstrap', async (c) => {
  const db = connection(c);
  await enforceRateLimit(db, 'bootstrap:' + peer(c), 5, 15);
  const secret = c.env.BOOTSTRAP_TOKEN;
  if (!secret || secret.length < 32 || !matchesSecret(c.req.header('X-Bootstrap-Token') ?? '', secret)) throw new HttpError(404, 'ไม่พบเส้นทาง');
  await bootstrap(db, identity.parse(await json(c)), c.env.AUTH_PEPPER ?? '');
  return result(c, { created: true }, 201);
});
api.post('/auth/login', async (c) => {
  const input = credentials.parse(await json(c));
  const db = connection(c);
  await enforceRateLimit(db, 'ip:' + peer(c), 30, 15);
  await enforceRateLimit(db, 'account:' + input.email, 8, 15);
  const token = await login(db, input.email, input.password, c.env.AUTH_PEPPER ?? '');
  c.header('Set-Cookie', sessionCookie(token));
  return result(c, { authenticated: true });
});

async function authenticate(c: APIContext, next: () => Promise<void>) {
  const user = await getSession(connection(c), c.req.raw);
  if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
  c.set('user', user);
  await next();
}
api.use('/admin/*', authenticate);
api.use('/auth/session', authenticate);
api.use('/auth/logout', authenticate);
api.use('/auth/password', authenticate);
api.get('/auth/session', (c) => {
  const { id, name, email, role } = c.get('user');
  return result(c, { id, name, email, role });
});
api.post('/auth/logout', async (c) => {
  const user = c.get('user');
  const db = connection(c);
  await db.batch([db.delete(sessions).where(eq(sessions.id, user.sessionId)), audit(db, user.id, 'logout', 'auth', user.id)]);
  c.header('Set-Cookie', sessionCookie('', 0));
  return result(c, { authenticated: false });
});
api.post('/auth/password', async (c) => {
  const input = z.object({ current: credentials.shape.password, password: securePassword }).parse(await json(c));
  const db = connection(c);
  const user = c.get('user');
  await enforceRateLimit(db, 'password:' + user.id, 6, 15);
  const [account] = await db.select().from(users).where(eq(users.id, user.id));
  const pepper = c.env.AUTH_PEPPER ?? '';
  if (!await verifyPassword(input.current, account?.passwordHash ?? null, pepper)) throw new HttpError(400, 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
  await db.batch([
    db.update(users).set({ passwordHash: await hashPassword(input.password, pepper) }).where(eq(users.id, user.id)),
    db.delete(sessions).where(eq(sessions.userId, user.id)),
    audit(db, user.id, 'password', 'users', user.id),
  ]);
  c.header('Set-Cookie', sessionCookie('', 0));
  return result(c, { updated: true });
});
api.get('/admin/dashboard', async (c) => {
  const db = connection(c);
  const [[total], [published], [draft], [unavailable], [activePromos], [articleCount], history] = await Promise.all([
    db.select({ value: count() }).from(products).where(isNull(products.deletedAt)),
    db.select({ value: count() }).from(products).where(and(isNull(products.deletedAt), eq(products.status, 'published'))),
    db.select({ value: count() }).from(products).where(and(isNull(products.deletedAt), eq(products.status, 'draft'))),
    db.select({ value: count() }).from(products).where(and(isNull(products.deletedAt), eq(products.availability, 'unavailable'))),
    db.select({ value: count() }).from(promotions).where(activePromotion()),
    db.select({ value: count() }).from(articles).where(isNull(articles.deletedAt)),
    canAccess(c.get('user').role, 'ADMIN') ? db.select({ action: auditLogs.action, resource: auditLogs.resource, createdAt: auditLogs.createdAt }).from(auditLogs)
      .orderBy(desc(auditLogs.createdAt)).limit(8) : [],
  ]);
  return result(c, { total: total.value, published: published.value, draft: draft.value, unavailable: unavailable.value, promotions: activePromos.value, articles: articleCount.value, history, status: 'ok' });
});
api.get('/admin/products', async (c) => {
  allowed(c, 'ADMIN');
  const q = c.req.query('q')?.slice(0, 100);
  return result(c, await connection(c).select({ id: products.id, sku: products.sku, name: products.name, slug: products.slug, status: products.status })
    .from(products).where(and(isNull(products.deletedAt), q ? sql`instr(lower(${products.name} || ' ' || ${products.sku}), lower(${q})) > 0` : undefined))
    .orderBy(desc(products.updatedAt), desc(products.id)).limit(50).offset((page(c) - 1) * 50));
});
api.get('/admin/products/csv', async (c) => {
  allowed(c, 'ADMIN');
  return c.body(await exportProducts(connection(c)), 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="products.csv"' });
});
api.post('/admin/products/csv', async (c) => {
  allowed(c, 'ADMIN');
  const { csv, commit } = z.object({ csv: z.string().max(512000), commit: z.boolean().default(false) }).parse(await json(c));
  const db = connection(c);
  let rows;
  try { rows = await previewProducts(db, csv); } catch { throw new HttpError(400, 'อ่าน CSV ไม่สำเร็จ ตรวจสอบหัวคอลัมน์และจำกัดจำนวนไม่เกิน 100 แถว'); }
  if (!commit) return result(c, { rows });
  const completed = [];
  for (const row of rows) {
    if (!row.product) { completed.push(row); continue; }
    try {
      await saveProduct(db, row.product, c.get('user').id);
      completed.push({ row: row.row, sku: row.sku, imported: true });
    } catch {
      completed.push({ row: row.row, sku: row.sku, error: 'บันทึกไม่ได้ กรุณาตรวจสอบ SKU และ slug' });
    }
  }
  return result(c, { rows: completed });
});
api.post('/admin/products/bulk', async (c) => {
  allowed(c, 'ADMIN');
  const input = z.object({
    ids: z.array(z.string().min(1).max(100)).min(1).max(50).refine((ids) => new Set(ids).size === ids.length),
    status: z.enum(['draft', 'published', 'archived']).optional(),
    availability: z.enum(['available', 'unavailable', 'on-request']).optional(),
    featured: z.boolean().optional(), remove: z.boolean().optional(),
  }).refine((row) => row.status || row.availability || row.featured !== undefined || row.remove).parse(await json(c));
  return result(c, await bulkProducts(connection(c), input, c.get('user').id));
});
api.get('/admin/products/:id', async (c) => {
  allowed(c, 'ADMIN');
  const item = await getProduct(connection(c), c.req.param('id'), true);
  if (!item) throw new HttpError(404, 'ไม่พบสินค้า');
  return result(c, item);
});
api.post('/admin/products', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, { id: await saveProduct(connection(c), productInput.parse(await json(c)), c.get('user').id) }, 201);
});
api.put('/admin/products/:id', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, { id: await saveProduct(connection(c), productInput.parse(await json(c)), c.get('user').id, c.req.param('id')) });
});
api.delete('/admin/products/:id', async (c) => {
  allowed(c, 'ADMIN');
  await hideProduct(connection(c), c.req.param('id'), c.get('user').id);
  return result(c, { archived: true });
});
api.get('/admin/products/:id/variants', async (c) => {
  allowed(c, 'ADMIN');
  const item = await getProduct(connection(c), c.req.param('id'), true);
  if (!item) throw new HttpError(404, 'ไม่พบสินค้า');
  return result(c, item.variants);
});
api.post('/admin/products/:id/variants', async (c) => {
  allowed(c, 'ADMIN');
  const id = await manageVariant(connection(c), c.req.param('id'), c.get('user').id, variantInput.parse(await json(c)));
  return result(c, { id }, 201);
});
api.put('/admin/products/:id/variants/:variantId', async (c) => {
  allowed(c, 'ADMIN');
  const id = await manageVariant(connection(c), c.req.param('id'), c.get('user').id, variantInput.parse(await json(c)), c.req.param('variantId'));
  return result(c, { id });
});
api.delete('/admin/products/:id/variants/:variantId', async (c) => {
  allowed(c, 'ADMIN');
  await manageVariant(connection(c), c.req.param('id'), c.get('user').id, null, c.req.param('variantId'));
  return result(c, { deleted: true });
});
api.get('/admin/content/:kind', async (c) => {
  const kind = c.req.param('kind');
  if (!isContentKind(kind)) throw new HttpError(404, 'ไม่พบหมวดเนื้อหา');
  allowContent(c, kind);
  const db = connection(c);
  const rows = await listContent(db, kind, { admin: true, limit: 50, offset: (page(c) - 1) * 50 });
  if (kind !== 'promotions') return result(c, rows);
  const links = await db.select().from(promotionProducts);
  return result(c, rows.map((row) => ({ ...row, productIds: links.filter((link) => link.promotionId === row.id).map((link) => link.productId) })));
});
api.post('/admin/content/:kind', async (c) => {
  const kind = c.req.param('kind');
  if (!isContentKind(kind)) throw new HttpError(404, 'ไม่พบหมวดเนื้อหา');
  allowContent(c, kind);
  return result(c, { id: await saveContent(connection(c), kind, await json(c), c.get('user').id) }, 201);
});
api.put('/admin/content/:kind/:id', async (c) => {
  const kind = c.req.param('kind');
  if (!isContentKind(kind)) throw new HttpError(404, 'ไม่พบหมวดเนื้อหา');
  allowContent(c, kind);
  return result(c, { id: await saveContent(connection(c), kind, await json(c), c.get('user').id, c.req.param('id')) });
});
api.delete('/admin/content/:kind/:id', async (c) => {
  const kind = c.req.param('kind');
  if (!isContentKind(kind)) throw new HttpError(404, 'ไม่พบหมวดเนื้อหา');
  allowContent(c, kind);
  await archiveContent(connection(c), kind, c.req.param('id'), c.get('user').id);
  return result(c, { archived: true });
});
api.get('/admin/media', async (c) => result(c, await listMedia(connection(c), page(c), c.req.query('q')?.slice(0, 100))));
api.get('/admin/media/limits', (c) => result(c, { bytes: maxImageBytes(c.env) }));
api.get('/admin/media/:id/references', async (c) => result(c, await mediaReferences(connection(c), c.req.param('id'))));
api.get('/admin/media/orphans', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, await orphanMedia(connection(c)));
});
api.post('/admin/media/cleanup', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, await cleanupMedia(connection(c), c.env.MEDIA, c.get('user').id));
});
api.post('/admin/media', async (c) => {
  const form = await c.req.formData();
  const file = form.get('image');
  if (!(file instanceof File)) throw new HttpError(400, 'กรุณาเลือกรูปภาพ');
  const alt = z.string().trim().min(1).max(240).parse(form.get('alt'));
  const caption = z.string().trim().max(400).parse(form.get('caption') ?? '');
  const variants = form.getAll('variant');
  if (!variants.every((item) => item instanceof File)) throw new HttpError(400, 'รูปแบบภาพย่อไม่ถูกต้อง');
  return result(c, await uploadMedia(connection(c), c.env, file, variants, alt, caption, c.get('user').id), 201);
});
api.patch('/admin/media/:id', async (c) => {
  const input = z.object({ alt: z.string().trim().min(1).max(240), caption: z.string().trim().max(400).optional() }).parse(await json(c));
  const db = connection(c);
  const id = c.req.param('id');
  const [rows] = await db.batch([
    db.update(media).set(input).where(and(eq(media.id, id), isNull(media.deletedAt))).returning({ id: media.id }),
    audit(db, c.get('user').id, 'update', 'media', id),
  ]);
  if (!rows.length) throw new HttpError(404, 'ไม่พบรูป');
  return result(c, { updated: true });
});
api.delete('/admin/media/:id', async (c) => {
  allowed(c, 'ADMIN');
  await deleteMedia(connection(c), c.req.param('id'), c.get('user').id);
  return result(c, { archived: true });
});
api.get('/admin/seo/report', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, await seoReport(connection(c)));
});
api.get('/admin/redirects', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, await connection(c).select().from(redirects).orderBy(redirects.source).limit(50).offset((page(c) - 1) * 50));
});
api.post('/admin/redirects', async (c) => {
  allowed(c, 'ADMIN');
  await saveRedirect(connection(c), redirectInput.parse(await json(c)), c.get('user').id);
  return result(c, { updated: true });
});
api.delete('/admin/redirects', async (c) => {
  allowed(c, 'ADMIN');
  await removeRedirect(connection(c), publicPathInput.parse(c.req.query('source')), c.get('user').id);
  return result(c, { deleted: true });
});
api.get('/admin/settings', async (c) => {
  allowed(c, 'ADMIN');
  return result(c, await getSettings(connection(c)));
});
api.put('/admin/settings', async (c) => {
  allowed(c, 'ADMIN');
  const raw = await json(c);
  if (!canAccess(c.get('user').role, 'SUPER_ADMIN') && raw && typeof raw === 'object' &&
    ['siteUrl', 'webAnalyticsToken', 'googleVerification'].some((key) => Object.hasOwn(raw, key))) throw new HttpError(403, 'ต้องใช้บัญชีผู้ดูแลระบบสูงสุด');
  await saveSettings(connection(c), raw, c.get('user').id);
  return result(c, { updated: true });
});
api.get('/admin/users', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  return result(c, await connection(c).select({ id: users.id, name: users.name, email: users.email, active: users.active, role: userRoles.role })
    .from(users).innerJoin(userRoles, eq(users.id, userRoles.userId)).orderBy(users.email).limit(50).offset((page(c) - 1) * 50));
});
api.post('/admin/users', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  const input = identity.extend({ role: roleSchema }).parse(await json(c));
  const db = connection(c);
  const id = crypto.randomUUID();
  await db.batch([
    db.insert(users).values({ id, name: input.name, email: input.email, passwordHash: await hashPassword(input.password, c.env.AUTH_PEPPER ?? '') }),
    db.insert(userRoles).values({ userId: id, role: input.role }), audit(db, c.get('user').id, 'create', 'users', id),
  ]);
  return result(c, { id }, 201);
});
api.patch('/admin/users/:id', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  const id = c.req.param('id');
  if (c.get('user').id === id) throw new HttpError(400, 'แก้ไขสิทธิ์ของบัญชีที่กำลังใช้งานจากหน้านี้ไม่ได้');
  const { role, active } = z.object({ role: roleSchema, active: z.boolean() }).parse(await json(c));
  const db = connection(c);
  const [row] = await db.select({ id: users.id }).from(users).where(eq(users.id, id));
  if (!row) throw new HttpError(404, 'ไม่พบผู้ใช้');
  await db.batch([
    db.update(users).set({ active }).where(eq(users.id, id)),
    db.delete(userRoles).where(eq(userRoles.userId, id)),
    db.insert(userRoles).values({ userId: id, role }),
    db.delete(sessions).where(eq(sessions.userId, id)),
    audit(db, c.get('user').id, 'update', 'users', id),
  ]);
  return result(c, { updated: true });
});
api.get('/admin/audit-logs', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  return result(c, await connection(c).select().from(auditLogs).orderBy(desc(auditLogs.createdAt), desc(auditLogs.id)).limit(50).offset((page(c) - 1) * 50));
});
api.get('/admin/backups', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  return result(c, await listBackups(c.env.MEDIA, c.req.query('cursor')));
});
api.post('/admin/backups', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  return result(c, await snapshotSettings(connection(c), c.env.MEDIA, c.get('user').id), 201);
});
api.post('/admin/backups/:id/restore', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  const { commit } = z.object({ commit: z.boolean().default(false) }).parse(await json(c));
  return result(c, await restoreSettings(connection(c), c.env.MEDIA, c.req.param('id'), commit, c.get('user').id));
});
api.get('/admin/backup', async (c) => {
  allowed(c, 'SUPER_ADMIN');
  const db = connection(c);
  const csv = await exportProducts(db);
  const config = await getSettings(db);
  const content = await Promise.all((['categories', 'brands', 'articles', 'promotions', 'services', 'pages', 'banners', 'reviews'] as const).map(async (kind) => {
    const rows = [];
    for (let offset = 0; ; offset += 100) {
      const batch = await listContent(db, kind, { admin: true, limit: 100, offset });
      rows.push(...batch);
      if (batch.length < 100) return [kind, rows];
    }
  }));
  const now = new Date().toISOString();
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, Date.now())),
    db.delete(rateLimits).where(lt(rateLimits.window, Math.floor(Date.now() / 900000) - 96)),
    audit(db, c.get('user').id, 'export', 'backup', now),
  ]);
  return c.body(JSON.stringify({ version: 1, createdAt: now, config, productsCsv: csv, content: Object.fromEntries(content) }), 200, {
    'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="content-export.json"',
  });
});
