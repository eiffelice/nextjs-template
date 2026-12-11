import { readFile, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { api } from '../../src/server/api';
import { database, type Bindings } from '../../src/server/db';
import { serveImage } from '../../src/server/media';
import { sitemap } from '../../src/server/discovery';
import { imageDimensions } from '../../src/lib/image';

const origin = 'http://localhost';
const random = () => randomBytes(32).toString('hex');
const password = random();
const email = 'owner@example.test';
let env: Bindings;
let dispose: () => Promise<void>;
let cookie: string;
async function call(path: string, method = 'GET', body?: object | FormData, headers: HeadersInit = {}) {
  const request = new Request(origin + '/api/v1' + path, {
    method, headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(body instanceof FormData || !body ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  return api.fetch(request, env);
}
beforeAll(async () => {
  const platform = await getPlatformProxy<Bindings>({ persist: false });
  dispose = platform.dispose;
  env = { ...platform.env, AUTH_PEPPER: random(), BOOTSTRAP_TOKEN: random() };
  const path = 'database/migrations/';
  for (const file of (await readdir(path)).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = await readFile(path + file, 'utf8');
    for (const statement of sql.split('--> statement-breakpoint').map((statement) => statement.trim()).filter(Boolean)) {
      await env.DB.prepare(statement).run();
    }
  }
  const response = await call('/auth/bootstrap', 'POST', { email, name: 'Owner', password }, { 'X-Bootstrap-Token': env.BOOTSTRAP_TOKEN! });
  expect(response.status, await response.clone().text()).toBe(201);
  const login = await call('/auth/login', 'POST', { email, password });
  expect(login.status, await login.clone().text()).toBe(200);
  cookie = login.headers.get('Set-Cookie')!.split(';')[0];
});
afterAll(async () => { if (dispose) await dispose(); });

describe('D1 and R2', () => {
  it('protects admin writes, manages an image, publishes and hides a catalog item', async () => {
    expect((await api.request('/api/v1/admin/products', {}, env)).status).toBe(401);
    expect((await call('/admin/products', 'POST', {}, { Origin: 'https://example.test' })).status).toBe(403);
    const form = new FormData();
    const fixture = new File([new Uint8Array(await readFile('tests/fixtures/photo.webp'))], 'photo.webp', { type: 'image/webp' });
    form.set('image', fixture);
    form.append('variant', fixture);
    form.set('alt', 'รูปตัวอย่าง');
    const imageResponse = await call('/admin/media', 'POST', form);
    expect(imageResponse.status, await imageResponse.clone().text()).toBe(201);
    const image = (await imageResponse.json() as { data: { id: string } }).data.id;
    const row = await database(env.DB).query.media.findFirst({ where: (table, { eq }) => eq(table.id, image) });
    expect(row?.width).toBeGreaterThan(0);
    expect(row?.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(row?.variants).toHaveLength(1);
    expect(await env.MEDIA.head(row!.key)).toBeTruthy();
    expect(await env.MEDIA.head(row!.variants[0].key)).toBeTruthy();
    expect(await (await call('/admin/media', 'POST', form)).json()).toMatchObject({ data: { id: image, duplicate: true } });
    const wrongType = new FormData();
    wrongType.set('image', new File([await fixture.arrayBuffer()], 'invalid.png', { type: 'image/png' }));
    wrongType.append('variant', fixture);
    wrongType.set('alt', 'ประเภทไม่ตรง');
    expect((await call('/admin/media', 'POST', wrongType)).status).toBe(415);
    const bytes = new Uint8Array(await fixture.arrayBuffer());
    expect(imageDimensions(bytes)).toMatchObject({ width: row?.width, height: row?.height, type: 'image/webp' });
    const input = { name: 'สินค้าทดสอบ', sku: 'TEST100', slug: 'test-item', attributes: [{ label: 'ขนาด', value: 'กลาง' }], mediaIds: [image], regularPrice: 120000 };
    const product = await call('/admin/products', 'POST', input);
    expect(product.status, await product.clone().text()).toBe(201);
    const id = (await product.json() as { data: { id: string } }).data.id;
    const base = '/admin/products/' + id + '/variants';
    const variant = await call(base, 'POST', { sku: 'TEST100-B', name: 'ดำ' });
    expect(variant.status, await variant.clone().text()).toBe(201);
    const variantId = (await variant.json() as { data: { id: string } }).data.id;
    expect((await call(base + '/' + variantId, 'PUT', { sku: 'TEST100-B', name: 'เทา' })).status).toBe(200);
    expect(await (await call(base)).json()).toMatchObject({ data: [{ id: variantId, name: 'เทา' }] });
    expect((await call(base + '/' + variantId, 'DELETE')).status).toBe(200);
    expect((await call('/products/test-item')).status).toBe(404);
    expect((await serveImage(database(env.DB), env.MEDIA, image, false)).status).toBe(404);
    expect((await call('/admin/media/' + image, 'DELETE')).status).toBe(409);
    const update = await call('/admin/products/' + id, 'PUT', { ...input, status: 'published' });
    expect(update.status, await update.clone().text()).toBe(200);
    expect((await call('/products/test-item')).status).toBe(200);
    expect((await serveImage(database(env.DB), env.MEDIA, image, false)).status).toBe(200);
    const filter = await call('/products?q=' + encodeURIComponent('ทดสอบ') + '&min=1000');
    expect(filter.status, await filter.clone().text()).toBe(200);
    expect(await filter.json()).toMatchObject({ data: { total: 1 } });
    expect((await call('/admin/products/' + id, 'DELETE')).status).toBe(200);
    expect((await call('/products/test-item')).status).toBe(404);
    expect((await call('/admin/media/' + image, 'DELETE')).status).toBe(200);
  });
  it('validates CSV rows and safe exports', async () => {
    const csv = 'sku,name,regularPrice,attributes\nTESTCSV,"=EVAL()",2000,size:L|weight:1:2\nTESTCSV,Duplicate,400,\nINVALID,Wrong,2.5,';
    const preview = await call('/admin/products/csv', 'POST', { csv });
    expect(preview.status, await preview.clone().text()).toBe(200);
    expect(await preview.json()).toMatchObject({ data: { rows: [{ row: 2, sku: 'TESTCSV' }, { row: 3, error: 'SKU หรือ slug ซ้ำ' }, { row: 4 }] } });
    const saved = await call('/admin/products/csv', 'POST', { csv, commit: true });
    expect(saved.status, await saved.clone().text()).toBe(200);
    const exported = await call('/admin/products/csv');
    const text = await exported.text();
    expect(text).toContain('"\'=EVAL()"');
    expect(text).toContain('"size:L|weight:1:2"');
  });
  it('rejects redirect cycles, publishes only eligible sitemap entries and restores an R2 snapshot', async () => {
    expect((await call('/admin/settings', 'PUT', { siteUrl: 'https://site.example.test' })).status).toBe(200);
    const redirect = (source: string, target: string) => call('/admin/redirects', 'POST', { source, target });
    expect((await redirect('/old', '/older')).status).toBe(200);
    expect((await redirect('/older', '/old')).status).toBe(409);
    expect((await redirect('/old', '/old')).status).toBe(409);
    expect((await redirect('/ghost', '/admin/login')).status).toBe(400);
    expect((await redirect('/old', '/%2F%2Fother.test')).status).toBe(400);
    const snapshot = await call('/admin/backups', 'POST', {});
    expect(snapshot.status, await snapshot.clone().text()).toBe(201);
    const { data: backup } = await snapshot.json() as { data: { id: string } };
    expect(await env.MEDIA.head('backups/settings/' + backup.id + '.json')).toBeTruthy();
    expect((await redirect('/old', '/')).status).toBe(200);
    expect((await call('/admin/settings', 'PUT', { footerText: 'เนื้อหาหลังสำรอง' })).status).toBe(200);
    const restorePath = '/admin/backups/' + backup.id + '/restore';
    expect(await (await call(restorePath, 'POST', {})).json()).toMatchObject({ data: { restored: false, redirects: 1 } });
    expect(await (await call('/admin/settings')).json()).toMatchObject({ data: { footerText: 'เนื้อหาหลังสำรอง' } });
    expect(await (await call(restorePath, 'POST', { commit: true })).json()).toMatchObject({ data: { restored: true, redirects: 1 } });
    expect(await (await call('/admin/settings')).json()).toMatchObject({ data: { footerText: '' } });
    expect(await (await call('/admin/redirects')).json()).toMatchObject({ data: [{ source: '/old', target: '/older' }] });
    const savePage = (slug: string, extra: object = {}) => call('/admin/content/pages', 'POST', { name: slug, slug, status: 'published', ...extra });
    expect((await savePage('company-detail')).status).toBe(201);
    expect((await savePage('noindex-page', { noindex: true })).status).toBe(201);
    expect((await savePage('alternate-page', { canonicalUrl: 'https://site.example.test/company-detail' })).status).toBe(201);
    const xml = await (await sitemap(database(env.DB), new URL(origin + '/sitemap.xml'), false)).text();
    expect(xml).toContain('/company-detail');
    expect(xml).not.toContain('/noindex-page');
    expect(xml).not.toContain('/alternate-page');
    expect(await (await call('/admin/seo/report')).json()).toMatchObject({ data: { brokenLinks: [{ href: '/older', label: '/old' }] } });
  });

  it('restricts editor sessions and revokes the cookie on logout', async () => {
    const editor = { email: 'editor@example.test', password: random(), name: 'Editor', role: 'EDITOR' };
    expect((await call('/admin/users', 'POST', editor)).status).toBe(201);
    const login = await call('/auth/login', 'POST', editor);
    expect(login.status, await login.clone().text()).toBe(200);
    const editorCookie = login.headers.get('Set-Cookie')!.split(';')[0];
    expect((await call('/admin/products', 'GET', undefined, { Cookie: editorCookie })).status).toBe(403);
    const editorHeaders = { Cookie: editorCookie };
    const fixture = new File([new Uint8Array(await readFile('tests/fixtures/small.webp'))], 'editor.webp', { type: 'image/webp' });
    const form = new FormData();
    form.set('image', fixture);
    form.set('alt', 'รูปทดสอบสิทธิ์');
    form.append('variant', fixture);
    expect((await call('/admin/media', 'POST', form, { Cookie: '' })).status).toBe(401);
    const uploaded = await call('/admin/media', 'POST', form, editorHeaders);
    expect(uploaded.status, await uploaded.clone().text()).toBe(201);
    const { data: { id } } = await uploaded.json() as { data: { id: string } };
    expect((await call('/admin/media/' + id, 'PATCH', { alt: 'รูปแก้ไขแล้ว', caption: 'คำบรรยาย' }, editorHeaders)).status).toBe(200);
    expect((await call('/admin/media/' + id, 'DELETE', undefined, editorHeaders)).status).toBe(403);
    expect((await call('/admin/backups', 'POST', {}, editorHeaders)).status).toBe(403);
    expect((await call('/admin/redirects', 'POST', { source: '/a', target: '/' }, editorHeaders)).status).toBe(403);
    expect((await call('/admin/content/articles', 'GET', undefined, { Cookie: editorCookie })).status).toBe(200);
    expect((await call('/auth/logout', 'POST', undefined, { Cookie: editorCookie })).status).toBe(200);
    expect((await call('/auth/session', 'GET', undefined, { Cookie: editorCookie })).status).toBe(401);
  });
});
