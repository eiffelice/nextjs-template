import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const bootstrap = process.env.APP_E2E_BOOTSTRAP!;
const email = 'owner@example.test';
const password = randomBytes(24).toString('hex');
const fits = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready;
  return document.documentElement.scrollWidth <= innerWidth;
});
const seriousViolations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations
  .filter(({ impact }) => impact === 'serious' || impact === 'critical').map(({ id, nodes }) => id + ': ' + nodes.map(({ target }) => target.join(' ')).join(', '));

test('an empty website serves its public routes safely on a phone', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  for (const path of ['/', '/products', '/search', '/brands', '/services', '/promotions', '/blog', '/about', '/contact', '/privacy', '/terms', '/robots.txt']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  expect((await request.get('/missing')).status()).toBe(404);
  const home = await request.get('/');
  expect(home.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(home.headers()['x-frame-options']).toBe('DENY');
  expect(await home.text()).toMatch(/<head>[\s\S]*<title>[\s\S]*<\/head>/);
  await page.setViewportSize({ width: 320, height: 844 });
  for (const path of ['/', '/contact', '/products']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await fits(page), path).toBe(true);
  }
  await page.goto('/');
  expect(await page.locator('.hero-media img').evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);
  expect(await seriousViolations(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the owner sets up the admin and runs the website', async ({ page, browser, baseURL }) => {
  await page.goto('/admin/setup');
  await page.getByLabel('ชื่อผู้ดูแล').fill('Owner');
  await page.getByLabel('อีเมล').fill(email);
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(password);
  await page.getByLabel('โทเคนสำหรับตั้งค่าระบบ').fill(bootstrap);
  await page.getByRole('button', { name: 'สร้างบัญชีและเข้าสู่ระบบ' }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  await expect(page.getByText('ฐานข้อมูลและคลังรูปเชื่อมต่อได้')).toBeVisible();

  await page.goto('/admin/media');
  await page.locator('input[type="file"]').first().setInputFiles({ name: 'photo.webp', mimeType: 'image/webp', buffer: await readFile('tests/fixtures/photo.webp') });
  await page.getByLabel(/คำอธิบายรูป|ข้อความแทนรูป|Alt/).first().fill('รูปทดสอบ');
  await page.getByRole('button', { name: /อัปโหลด/ }).click();
  await expect(page.locator('.manage-images img')).toHaveCount(1);

  await page.goto('/admin/products/create');
  await page.getByLabel('ชื่อสินค้า', { exact: true }).fill('สินค้าทดสอบ');
  await page.getByLabel('SKU', { exact: true }).fill('E2E-1');
  await page.getByLabel('ราคาปกติ').fill('150');
  await page.getByRole('combobox', { name: 'เผยแพร่' }).selectOption('published');
  await page.getByRole('button', { name: 'เพิ่มคุณสมบัติ' }).click();
  await page.getByLabel('ชื่อคุณสมบัติ').fill('วัสดุ');
  await page.getByLabel('ค่า', { exact: true }).fill('ไม้');
  await page.getByRole('checkbox', { name: 'รูปทดสอบ' }).check();
  await page.getByRole('button', { name: 'บันทึกสินค้า' }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[\w-]+\/edit/);
  await page.goto(page.url().replace('/edit', '/preview').replace(/\?.*$/, ''));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('สินค้าทดสอบ');

  const visitor = await browser.newContext({ baseURL });
  const guest = await visitor.newPage();
  await guest.goto('/products/' + encodeURIComponent('สินค้าทดสอบ'));
  await expect(guest.getByRole('definition').filter({ hasText: 'ไม้' })).toBeVisible();
  expect(await guest.locator('.gallery img').evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);

  const api = (path: string, data: object, method = 'POST') => page.request.fetch('/api/v1/admin' + path, { method, data, headers: { Origin: baseURL! } });
  expect((await api('/content/pages', { name: 'หน้าใหม่', slug: 'หน้าใหม่', description: 'เนื้อหาหน้าใหม่', status: 'published' })).status()).toBe(201);
  await guest.goto('/' + encodeURIComponent('หน้าใหม่'));
  await expect(guest.getByText('เนื้อหาหน้าใหม่').first()).toBeVisible();
  expect((await api('/redirects', { source: '/old-page', target: '/contact' })).status()).toBe(200);
  const moved = await visitor.request.get('/old-page', { maxRedirects: 0 });
  expect(moved.status()).toBe(308);
  expect(moved.headers().location).toBe('/contact');

  await page.goto('/admin/settings');
  await page.getByLabel('ชื่อเว็บไซต์หรือธุรกิจ').fill('ร้านทดสอบ');
  await page.getByLabel('เบอร์โทรศัพท์', { exact: true }).fill('02-000-0000');
  await page.getByRole('button', { name: 'บันทึกการตั้งค่า' }).click();
  await expect(page.getByText('บันทึกการตั้งค่าแล้ว')).toBeVisible();
  await guest.goto('/contact');
  await expect(guest.locator('main a[href="tel:020000000"]')).toBeVisible();

  expect((await api('/settings', { maintenance: 'on' }, 'PUT')).status()).toBe(200);
  expect((await visitor.request.get('/')).status()).toBe(503);
  expect((await page.request.get('/')).status()).toBe(200);
  expect((await api('/settings', { maintenance: 'off' }, 'PUT')).status()).toBe(200);
  expect((await visitor.request.get('/')).status()).toBe(200);
  await visitor.close();

  await page.goto('/admin/dashboard');
  expect(await seriousViolations(page)).toEqual([]);
  expect((await page.request.get('/admin/no-such-page')).status()).toBe(404);
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});
