import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { csvCell } from '../../src/server/csv';
import { canAccess, hashPassword, sessionCookie, verifyPassword } from '../../src/server/auth';
import { catalogQuery, productInput, promotionInput, slugify } from '../../src/schemas/catalog';
import { price } from '../../src/lib/site';

describe('catalog rules', () => {
  it('normalizes Thai slugs while keeping tone marks', () => {
    expect(slugify('  สินค้าใหม่ รุ่น A/20 ')).toBe('สินค้าใหม่-รุ่น-a-20');
  });
  it('stores integers and rejects promotion prices above the regular price', () => {
    const item = { name: 'Sample', slug: 'sample', sku: 'AA', regularPrice: 1500 };
    expect(productInput.safeParse({ ...item, salePrice: 1501 }).success).toBe(false);
    expect(productInput.safeParse({ ...item, salePrice: 9.99 }).success).toBe(false);
    expect(productInput.parse({ ...item, salePrice: 1200 }).salePrice).toBe(1200);
    expect(price(null)).toBe('สอบถามราคา');
    expect(price(123400)).toContain('1,234.00');
  });
  it('accepts only valid price bounds and dates', () => {
    expect(catalogQuery.parse({ min: '0', max: '1900', page: '2' })).toMatchObject({ min: 0, max: 1900, page: 2 });
    expect(catalogQuery.parse({ min: '-2', max: '', page: '1.5' })).toMatchObject({ page: 1 });
    const dates = { name: 'Sample', slug: 'sample', startsAt: '2026-12-01T10:00:00+07:00' };
    expect(promotionInput.parse(dates).startsAt).toBe('2026-12-01T03:00:00.000Z');
    expect(promotionInput.safeParse({ ...dates, endsAt: '2026-11-29T10:00:00+07:00' }).success).toBe(false);
  });
  it('neutralizes spreadsheet formulas and escapes quotes', () => {
    expect(csvCell(' =SUM(2,2)')).toBe('"\' =SUM(2,2)"');
    expect(csvCell('A"B')).toBe('"A""B"');
  });
});

describe('authentication', () => {
  it('hashes with a random salt and checks the pepper', async () => {
    const pepper = randomBytes(32).toString('hex');
    const password = randomBytes(24).toString('hex');
    const hash = await hashPassword(password, pepper);
    expect(await hashPassword(password, pepper)).not.toBe(hash);
    expect(await verifyPassword(password, hash, pepper)).toBe(true);
    expect(await verifyPassword(password, hash, randomBytes(32).toString('hex'))).toBe(false);
    expect(await verifyPassword(password, null, pepper)).toBe(false);
  });
  it('enforces permission hierarchy and secure session cookies', () => {
    expect(canAccess('ADMIN', 'EDITOR')).toBe(true);
    expect(canAccess('EDITOR', 'ADMIN')).toBe(false);
    expect(sessionCookie('token')).toMatch(/Secure; HttpOnly; SameSite=Strict/);
  });
});
