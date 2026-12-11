import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ProductDetail } from '@/components/site/ProductDetail';
import { SiteShell } from '@/components/site/SiteShell';
import { areaEnabled } from '@/config/modules';
import { canAccess } from '@/server/auth';
import { getProduct } from '@/server/catalog';
import { currentAccount, siteData } from '@/server/page-data';
import { runtime } from '@/server/runtime';

export const metadata: Metadata = { title: 'ตัวอย่างก่อนเผยแพร่', robots: 'noindex, nofollow' };

export default async function ProductPreview({ params }: { params: Promise<{ id: string }> }) {
  const account = await currentAccount();
  if (!account) redirect('/admin/login');
  if (!canAccess(account.role, 'ADMIN') || !areaEnabled('products')) notFound();
  const { id } = await params;
  const [item, { config, availability }] = await Promise.all([getProduct(runtime().db, id, true), siteData()]);
  if (!item) notFound();
  return <SiteShell config={config} availability={availability}>
    <section className="container section"><p>ตัวอย่างสำหรับผู้ดูแล</p><a className="text-link" href={'/admin/products/' + encodeURIComponent(id) + '/edit'}>กลับไปแก้ไข</a></section>
    <ProductDetail item={item} config={config} preview />
  </SiteShell>;
}
