import { z } from 'zod';
import { siteConfig } from '../config/site';

const line = z.string().trim().max(200);
const body = z.string().trim().max(20000);
const reference = z.string().trim().min(1).max(100).nullable();
const money = z.number().int().min(0).max(999_999_999).nullable();
const seoFields = {
  canonicalUrl: z.url({ protocol: /^https$/ }).max(750).or(z.literal('')).optional(),
  noindex: z.boolean().optional(),
};
export const lifecycle = z.enum(['draft', 'published', 'archived']);
export const availability = z.enum(['available', 'unavailable', 'on-request']);
export const slug = z.string().trim().toLowerCase().regex(/^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u).max(120);
export const slugify = (value: string) => value.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').slice(0, 120).replace(/^-|-$/g, '');

export const variantInput = z.object({ sku: line.min(1), name: line.min(1), availability: availability.default('on-request') });
export const attributeInput = z.object({ label: line.min(1), value: line.min(1) });
export type VariantInput = z.infer<typeof variantInput>;
export const productInput = z.object({
  sku: line.min(1), name: line.min(1), slug, categoryId: reference.default(null), brandId: reference.default(null),
  description: body.default(''), shortDescription: z.string().trim().max(500).default(''), model: line.default(''),
  regularPrice: money.default(null), salePrice: money.default(null), currency: z.literal(siteConfig.currency).default(siteConfig.currency),
  attributes: z.array(attributeInput).max(30).default([]),
  availability: availability.default('on-request'), featured: z.boolean().default(false), status: lifecycle.default('draft'),
  seoTitle: line.default(''), seoDescription: z.string().trim().max(320).default(''), ...seoFields,
  mediaIds: z.array(z.string().min(1).max(100)).max(16).default([]),
  variants: z.array(variantInput).max(30).default([]),
}).superRefine((value, ctx) => {
  if (value.salePrice !== null && (value.regularPrice === null || value.salePrice > value.regularPrice)) {
    ctx.addIssue({ code: 'custom', path: ['salePrice'], message: 'ราคาโปรโมชั่นต้องไม่เกินราคาปกติ' });
  }
  if (new Set(value.mediaIds).size !== value.mediaIds.length) {
    ctx.addIssue({ code: 'custom', path: ['mediaIds'], message: 'มีรูปซ้ำ' });
  }
  if (new Set(value.variants.map((variant) => variant.sku)).size !== value.variants.length) {
    ctx.addIssue({ code: 'custom', path: ['variants'], message: 'SKU ตัวเลือกซ้ำ' });
  }
});

export const contentInput = z.object({
  name: line.min(1), slug, description: body.default(''), status: lifecycle.default('draft'),
  sortOrder: z.number().int().min(0).max(10000).default(0), mediaId: reference.default(null),
  seoTitle: line.default(''), seoDescription: z.string().trim().max(320).default(''), ...seoFields,
});
export const dateValue = z.iso.datetime({ offset: true }).transform((value) => new Date(value).toISOString());
export const promotionInput = contentInput.extend({
  startsAt: dateValue.nullable().default(null), endsAt: dateValue.nullable().default(null),
  productIds: z.array(z.string().min(1).max(100)).max(30).default([]),
}).refine((item) => !item.startsAt || !item.endsAt || item.startsAt < item.endsAt, { path: ['endsAt'], message: 'วันสิ้นสุดต้องอยู่หลังวันเริ่มต้น' });

function unsigned(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined;
  return Number(value);
}

export const catalogQuery = z.object({
  q: z.string().trim().max(100).catch(''), category: slug.optional().catch(undefined), brand: slug.optional().catch(undefined),
  availability: availability.optional().catch(undefined), sort: z.enum(['latest', 'name', 'price-asc', 'price-desc']).catch('latest'),
  page: z.preprocess(unsigned, z.number().int().min(1).max(10000).catch(1)),
  min: z.preprocess(unsigned, money.unwrap().optional().catch(undefined)),
  max: z.preprocess(unsigned, money.unwrap().optional().catch(undefined)),
  featured: z.enum(['1']).optional().catch(undefined), promotion: z.enum(['1']).optional().catch(undefined),
  view: z.enum(['grid', 'list']).catch('grid'),
});
export type ProductInput = z.infer<typeof productInput>;
export type CatalogQuery = z.infer<typeof catalogQuery>;
