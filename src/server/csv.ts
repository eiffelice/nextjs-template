import { parse } from 'csv-parse/sync';
import { isNull } from 'drizzle-orm';
import { products, type ProductAttribute } from '../../database/schema';
import { productInput, slugify, type ProductInput } from '../schemas/catalog';
import type { DB } from './db';

const fields = ['sku', 'name', 'slug', 'model', 'shortDescription', 'description', 'regularPrice', 'salePrice', 'attributes', 'availability', 'status'] as const;
/** Attributes travel through CSV as `label:value|label:value`. */
const writeAttributes = (rows: ProductAttribute[]) => rows.map(({ label, value }) => label + ':' + value).join('|');
const readAttributes = (text = '') => text.split('|').map((item) => item.trim()).filter(Boolean).map((item) => {
  const separator = item.indexOf(':');
  return { label: item.slice(0, Math.max(separator, 0)).trim(), value: item.slice(separator + 1).trim() };
});
export const csvCell = (value: number | string | null) => {
  const plain = String(value ?? '');
  const neutralized = typeof value === 'string' && (/^\s*[=+@-]/.test(plain) || /^[\t\r\n]/.test(plain)) ? "'" + plain : plain;
  return '"' + neutralized.replace(/"/g, '""') + '"';
};

export async function exportProducts(db: DB) {
  const rows = await db.select().from(products).where(isNull(products.deletedAt));
  return '\uFEFF' + [fields.join(','), ...rows.map((row) =>
    fields.map((field) => csvCell(field === 'attributes' ? writeAttributes(row.attributes) : row[field])).join(','))
  ].join('\r\n');
}

export async function previewProducts(db: DB, input: string) {
  const records = parse(input, { columns: true, bom: true, skip_empty_lines: true, max_record_size: 25000 }) as Record<string, string>[];
  if (records.length > 100) throw new Error('นำเข้าได้สูงสุดครั้งละ 100 แถว');
  const present = await db.select({ sku: products.sku, slug: products.slug }).from(products);
  const skus = new Set(present.map((row) => row.sku));
  const slugs = new Set(present.map((row) => row.slug));
  return records.map((record, index) => {
    const row = index + 2;
    const parsed = productInput.safeParse({
      ...record, slug: record.slug || slugify(record.name ?? ''),
      regularPrice: record.regularPrice?.trim() ? Number(record.regularPrice) : null,
      salePrice: record.salePrice?.trim() ? Number(record.salePrice) : null,
      attributes: readAttributes(record.attributes),
      status: record.status || 'draft', availability: record.availability || 'on-request',
    });
    if (!parsed.success) return { row, sku: record.sku ?? '', error: parsed.error.issues.map((issue) => issue.path.join('.') + ' ' + issue.message).join(', ') };
    const product: ProductInput = parsed.data;
    if (skus.has(product.sku) || slugs.has(product.slug)) return { row, sku: product.sku, error: 'SKU หรือ slug ซ้ำ' };
    skus.add(product.sku);
    slugs.add(product.slug);
    return { row, sku: product.sku, product };
  });
}
