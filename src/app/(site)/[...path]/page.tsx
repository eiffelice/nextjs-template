import { ArrowRight, ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { Catalog } from '@/components/site/Catalog';
import { ContactButtons } from '@/components/site/ContactButtons';
import { JsonLd } from '@/components/site/JsonLd';
import { Location } from '@/components/site/Location';
import { ProductDetail } from '@/components/site/ProductDetail';
import { SiteShell } from '@/components/site/SiteShell';
import { siteConfig } from '@/config/site';
import type { SiteSettings } from '@/lib/site';
import type { SiteAvailability } from '@/server/content';
import { pageMetadata } from '@/server/metadata';
import { siteData } from '@/server/page-data';
import { resolvePublicRoute, type PublicView } from '@/server/public-route';
import { decodeSegment } from '@/server/request';

type Props = { params: Promise<{ path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function resolve({ params, searchParams }: Props) {
  const joined = (await params).path.map(decodeSegment).join('/');
  const search = new URLSearchParams(Object.entries(await searchParams)
    .flatMap(([key, value]) => (Array.isArray(value) ? value : [value ?? '']).map((item) => [key, item]))).toString();
  return { route: await resolvePublicRoute(joined, search), search };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { route } = await resolve(props);
  if ('redirect' in route) permanentRedirect(route.redirect);
  if ('missing' in route) notFound();
  return pageMetadata((await siteData()).config, route.meta);
}

export default async function PublicPage(props: Props) {
  const { route, search } = await resolve(props);
  if ('redirect' in route) permanentRedirect(route.redirect);
  if ('missing' in route) notFound();
  const { config, availability } = await siteData();
  return <SiteShell config={config} availability={availability} path={route.view.path}>
    <JsonLd items={route.structured} />
    <View view={route.view} config={config} availability={availability} search={search} />
  </SiteShell>;
}

function View({ view, config, availability, search }: { view: PublicView; config: SiteSettings; availability: SiteAvailability; search: string }) {
  if (view.kind === 'catalog') return <Catalog title={view.title} intro={view.description} category={view.category} brand={view.brand} config={config} hasProducts={availability.products} path={view.path} search={search} />;
  if (view.kind === 'product') return <ProductDetail config={config} item={view.product} permalink={view.permalink} />;
  return <>
    <div className="page-banner"><div className="container"><nav className="crumb" aria-label="เส้นทางหน้า"><a href="/">หน้าหลัก</a><ChevronRight size={14} aria-hidden="true" /><span>{view.title}</span></nav><h1>{view.title}</h1></div></div>
    <div className="container section">
      {view.kind === 'contact' && <Location config={config} contact />}
      {view.kind === 'content' && <article className="prose">{view.image && <img src={view.image} alt={view.imageAlt} loading="lazy" />}<p>{view.text}</p>{view.root === 'privacy' && <a className="text-link" href="/contact">ติดต่อเราเรื่องข้อมูลส่วนบุคคล</a>}</article>}
      {view.kind === 'collection' && (view.items.length ? <div className="content-grid">{view.items.map((item) => <article className="content-card" key={item.id}>
        {item.mediaId && <img src={'/images/' + item.mediaId} alt="" width="480" height="240" loading="lazy" />}
        <h2>{view.root === 'blog' || view.root === 'brands' ? <a className="text-link" href={'/' + view.root + '/' + encodeURIComponent(item.slug)}>{item.name} <ArrowRight size={16} aria-hidden="true" /></a> : item.name}</h2>
        <p>{view.root === 'blog' && item.description.length > 220 ? item.description.slice(0, 220) + '…' : item.description}</p>
        {view.root === 'promotions' && availability.products && <a href="/products?promotion=1" className="text-link">ดู{siteConfig.labels.products}ที่ร่วมรายการ <ArrowRight size={16} aria-hidden="true" /></a>}
      </article>)}</div> : <div className="empty-state"><p>ยังไม่มีรายการในขณะนี้</p><div className="actions"><ContactButtons config={config} /></div></div>)}
      {view.kind === 'collection' && (view.page > 1 || view.hasNext) && <nav className="pagination" aria-label="หน้ารายการ">{view.page > 1 && <a className="button outline" href={view.path + '?page=' + (view.page - 1)}>ก่อนหน้า</a>}<span>หน้า {view.page}</span>{view.hasNext && <a className="button outline" href={view.path + '?page=' + (view.page + 1)}>ถัดไป</a>}</nav>}
    </div>
  </>;
}
