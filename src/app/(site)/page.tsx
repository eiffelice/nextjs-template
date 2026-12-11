import { ArrowRight, ArrowUpRight, Briefcase, Clock, MapPin, MessageCircle, Phone, Sparkles, Tag } from 'lucide-react';
import type { Metadata } from 'next';
import { Fragment } from 'react';
import { categories as categoryTable } from '../../../database/schema';
import { JsonLd } from '@/components/site/JsonLd';
import { Location } from '@/components/site/Location';
import { ProductCard } from '@/components/site/ProductCard';
import { SiteShell } from '@/components/site/SiteShell';
import { areaEnabled, sectionEnabled } from '@/config/modules';
import { siteConfig } from '@/config/site';
import { mapLink, tel } from '@/lib/site';
import { catalogQuery } from '@/schemas/catalog';
import { listCatalogOptions, listProducts } from '@/server/catalog';
import { listContent, type ContentKind } from '@/server/content';
import { pageMetadata } from '@/server/metadata';
import { siteData } from '@/server/page-data';
import { runtime } from '@/server/runtime';
import { organization } from '@/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata((await siteData()).config, { path: '/' });
}

export default async function HomePage() {
  const { db } = runtime();
  const { config, availability } = await siteData();
  const { labels, highlights } = siteConfig;
  const content = (kind: ContentKind, limit: number) => areaEnabled(kind) ? listContent(db, kind, { limit }) : Promise.resolve([]);
  const products = (query: object) => areaEnabled('products') ? listProducts(db, catalogQuery.parse(query), 4).then((result) => result.items) : Promise.resolve([]);
  const [categories, featured, newest, promotions, brands, services, reviews, articles, banners, aboutPages] = await Promise.all([
    areaEnabled('categories') ? listCatalogOptions(db, categoryTable, 8) : Promise.resolve([]),
    products({ featured: '1' }), products({}), content('promotions', 3), content('brands', 8), content('services', 3),
    content('reviews', 3), content('articles', 3), listContent(db, 'banners', { limit: 1 }), listContent(db, 'pages', { slug: 'about', limit: 1 }),
  ]);
  const banner = banners[0];
  const heroMediaId = banner?.mediaId || aboutPages[0]?.mediaId;
  const heroAlt = heroMediaId ? (await db.query.media.findFirst({ where: (table, { eq }) => eq(table.id, heroMediaId) }))?.alt ?? '' : '';
  const heroImage = heroMediaId ? '/images/' + heroMediaId : siteConfig.assets.hero;
  const customLink = banner && 'link' in banner && typeof banner.link === 'string' ? banner.link : '';
  const hasContent: Record<string, boolean> = { products: availability.products, search: availability.products, category: availability.products,
    promotions: availability.promotions, blog: availability.articles, brands: availability.brands };
  const destination = /^\/([^/?#]+)/.exec(customLink)?.[1] ?? '';
  const bannerLink = areaEnabled(destination) && !(Object.hasOwn(hasContent, destination) && !hasContent[destination]) ? customLink : '';
  const map = mapLink(config);
  const collections = {
    promotions: { items: promotions, name: labels.promotions, href: '/promotions', linked: false },
    brands: { items: brands, name: labels.brands, href: '/brands', linked: true },
    services: { items: services, name: labels.services, href: '/services', linked: false },
    reviews: { items: reviews, name: labels.reviews, href: '', linked: false },
    articles: { items: articles, name: labels.articles, href: '/blog', linked: true },
  };
  function renderSection(section: string) {
    if (!sectionEnabled(section)) return null;
    if (section === 'categories' && categories.length) return <section className="section container" id="categories">
      <div className="section-title"><h2>{labels.categories}</h2><a className="text-link" href="/products">ดูทั้งหมด <ArrowRight size={16} aria-hidden="true" /></a></div>
      <div className="category-grid">{categories.map((item) => <a key={item.slug} href={'/category/' + encodeURIComponent(item.slug)} className="category-card"><span className="category-icon"><Tag size={27} aria-hidden="true" /></span><strong>{item.name}</strong><ArrowRight size={17} aria-hidden="true" /></a>)}</div>
    </section>;
    if (section === 'featured' || section === 'new') {
      const items = section === 'featured' ? featured : newest;
      if (!items.length) return null;
      return <section className="section container"><div className="section-title"><h2>{labels.products + (section === 'featured' ? 'แนะนำ' : 'ใหม่')}</h2><a className="text-link" href="/products">ดูทั้งหมด <ArrowRight size={16} aria-hidden="true" /></a></div><div className="product-grid">{items.map((item) => <ProductCard key={item.id} item={item} />)}</div></section>;
    }
    if (section === 'services' && services.length) return <section className="container section"><div className="service-promo"><span className="service-icon"><Briefcase size={42} aria-hidden="true" /></span><div><p className="eyebrow">{labels.services}</p><h2>{services[0].name}</h2><p>{services[0].description}</p></div><a href="/services" className="button light">ดูรายละเอียด <ArrowRight size={17} aria-hidden="true" /></a></div></section>;
    if (section === 'location' && (config.address || config.phone || map)) return <div className="container section"><Location config={config} /></div>;
    if (section !== 'services' && Object.hasOwn(collections, section)) {
      const { items, name, href, linked } = collections[section as keyof typeof collections];
      if (!items.length) return null;
      return <section className="section container"><div className="section-title"><h2>{name}</h2>{href && <a className="text-link" href={href}>ดูทั้งหมด <ArrowRight size={16} aria-hidden="true" /></a>}</div><div className="content-grid">{items.map((item) => <article className="content-card" key={item.id}><h3>{linked ? <a href={href + '/' + encodeURIComponent(item.slug)}>{item.name} <ArrowRight size={14} aria-hidden="true" /></a> : item.name}</h3><p>{item.description}</p></article>)}</div></section>;
    }
    return null;
  }
  return <SiteShell config={config} availability={availability} path="/">
    <JsonLd items={[organization(config)]} />
    <section className="hero container">
      <div className="hero-copy">
        {config.tagline && <p className="eyebrow"><span className="dot"></span> {config.tagline}</p>}
        <h1>{banner?.name || config.homeTitle}</h1>
        <p className="hero-description">{banner?.description || config.homeDescription}</p>
        {config.hours && <p className="hero-hours"><Clock size={16} aria-hidden="true" /> <span>{config.hours}</span></p>}
        <div className="actions">
          {config.phone ? <a className="button" href={tel(config.phone)}><Phone size={17} aria-hidden="true" /> โทรเลย</a> : <a className="button" href="/contact">ติดต่อเรา <ArrowRight size={17} aria-hidden="true" /></a>}
          {config.lineUrl && <a className="button outline" href={config.lineUrl}><MessageCircle size={17} aria-hidden="true" /> LINE</a>}
          {bannerLink ? <a className="button outline" href={bannerLink}>ดูรายละเอียด {bannerLink.startsWith('/') ? <ArrowRight size={17} aria-hidden="true" /> : <ArrowUpRight size={17} aria-hidden="true" />}</a>
            : availability.products ? <a className="button outline" href="/products">ดู{labels.products} <ArrowRight size={17} aria-hidden="true" /></a>
              : areaEnabled('services') ? <a className="button outline" href="/services">ดู{labels.services} <ArrowRight size={17} aria-hidden="true" /></a> : null}
        </div>
        {map && <a className="hero-location" href={map}><MapPin size={16} aria-hidden="true" /> เปิดแผนที่ <ArrowUpRight size={14} aria-hidden="true" /></a>}
      </div>
      <figure className={'hero-media' + (heroMediaId ? '' : ' placeholder')}>
        <img src={heroImage} alt={heroAlt} width="1280" height="853" fetchPriority="high" />
      </figure>
    </section>
    {highlights.length > 0 && <div className="advantages"><div className="container advantages-inner">
      {highlights.map((item) => <div key={item.title}><span className="benefit-icon"><Sparkles size={22} aria-hidden="true" /></span><div><strong>{item.title}</strong><small>{item.text}</small></div></div>)}
    </div></div>}
    {config.homeOrder.split(',').map((section) => <Fragment key={section}>{renderSection(section)}</Fragment>)}
  </SiteShell>;
}
