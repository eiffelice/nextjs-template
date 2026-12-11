import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { redirects } from '../../database/schema';
import type { DB } from './db';
import { audit, HttpError } from './shared';

/** Slugs a CMS page cannot take, because the website already serves those routes. */
export const reservedSlugs = new Set(['admin', 'api', 'images', 'products', 'search', 'category', 'contact', 'brands', 'blog', 'promotions', 'services']);

export function normalizePublicPath(value: string) {
  if (value === '/') return '/';
  const parts = value.replace(/\/$/, '').split('/').slice(1);
  if (!value.startsWith('/') || !parts.length || parts.length > 8) return;
  try {
    const decoded = parts.map((part) => decodeURIComponent(part).normalize('NFC'));
    if (decoded.some((part) => !/^[\p{L}\p{M}\p{N}_-]+$/u.test(part)) ||
        ['admin', 'api', 'images', '_next', 'cdn-cgi'].includes(decoded[0].toLowerCase())) return;
    return '/' + decoded.map((part) => encodeURIComponent(part)).join('/');
  } catch { return; }
}
export const publicPathInput = z.string().max(750).transform((value, ctx) => {
  const path = normalizePublicPath(value);
  if (path) return path;
  ctx.addIssue({ code: 'custom', message: 'ใช้เส้นทางภายในเว็บไซต์ เช่น /products/new-item' });
  return z.NEVER;
});
export const redirectInput = z.object({ source: publicPathInput.refine((value) => value !== '/'), target: publicPathInput });
export const contentPrefix: Record<string, string> = { categories: '/category/', brands: '/brands/', articles: '/blog/', pages: '/' };

export function slugRedirects(db: DB, prefix: string, previous: string, next: string) {
  const source = prefix + encodeURIComponent(previous);
  const target = prefix + encodeURIComponent(next);
  return [
    db.delete(redirects).where(eq(redirects.source, target)),
    db.update(redirects).set({ target }).where(eq(redirects.target, source)),
    db.insert(redirects).values({ source, target }).onConflictDoUpdate({ target: redirects.source, set: { target } }),
  ];
}
export async function saveRedirect(db: DB, row: z.infer<typeof redirectInput>, userId: string) {
  await db.batch([
    db.insert(redirects).values(row).onConflictDoUpdate({ target: redirects.source, set: { target: row.target } }),
    audit(db, userId, 'update', 'redirects', row.source),
  ]);
}
export async function removeRedirect(db: DB, source: string, userId: string) {
  const [rows] = await db.batch([
    db.delete(redirects).where(eq(redirects.source, source)).returning({ source: redirects.source }),
    audit(db, userId, 'delete', 'redirects', source),
  ]);
  if (!rows.length) throw new HttpError(404, 'ไม่พบเส้นทางเปลี่ยนหน้า');
}
export async function redirectFor(db: DB, path: string) {
  const source = normalizePublicPath(path);
  if (!source) return;
  const [row] = await db.select({ target: redirects.target }).from(redirects).where(eq(redirects.source, source)).limit(1);
  return row && normalizePublicPath(row.target);
}
