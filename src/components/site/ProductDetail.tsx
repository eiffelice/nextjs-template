import { Image as ImageIcon } from 'lucide-react';
import { Fragment } from 'react';
import { siteConfig } from '@/config/site';
import { availabilityLabels, price, type SiteSettings } from '@/lib/site';
import { catalogQuery } from '@/schemas/catalog';
import { getProduct, listProducts } from '@/server/catalog';
import { runtime } from '@/server/runtime';
import { ContactButtons } from './ContactButtons';
import { ProductCard } from './ProductCard';
import { ShareButtons } from './ShareButtons';

type Props = { config: SiteSettings; item: NonNullable<Awaited<ReturnType<typeof getProduct>>>; permalink?: string; preview?: boolean };

export async function ProductDetail({ config, item, permalink = '', preview }: Props) {
  const { labels } = siteConfig;
  const imageUrl = (url: string) => preview ? url + (url.includes('?') ? '&' : '?') + 'preview=1' : url;
  const nearby = !preview && item.categorySlug
    ? (await listProducts(runtime().db, catalogQuery.parse({ category: item.categorySlug }), 5)).items.filter(({ id }) => id !== item.id).slice(0, 4) : [];
  const specs: [string, string | null][] = [
    ['SKU', item.sku], [labels.brands, item.brand], ['รุ่น', item.model], [labels.categories, item.category],
    ...item.attributes.map(({ label, value }) => [label, value] as [string, string]),
    ['สถานะ', availabilityLabels[item.availability]],
  ];
  return <div className="container section">
    <nav className="crumb" aria-label="เส้นทางหน้า"><a href="/">หน้าหลัก</a> / <a href="/products">{labels.products}</a> / <span>{item.name}</span></nav>
    <div className="product-detail">
      <div className="gallery">
        {item.images.length ? item.images.map((image, index) => <figure key={image.id}><a href={imageUrl(image.url)} target="_blank" rel="noopener" aria-label={'ขยายภาพ ' + (index + 1)}><img src={imageUrl(image.url)} srcSet={image.sources.length ? image.sources.map(({ width, url }) => imageUrl(url) + ' ' + width + 'w').join(', ') : undefined} sizes="(max-width: 760px) 94vw, 560px" alt={image.alt} loading={index ? 'lazy' : 'eager'} /></a>{image.caption && <figcaption>{image.caption}</figcaption>}</figure>)
          : <div className="photo-placeholder"><div><ImageIcon size={40} aria-hidden="true" /><p>ยังไม่มีรูปภาพ</p></div></div>}
      </div>
      <article className="detail-copy">
        <p className="eyebrow">{item.sku}</p><h1>{item.name}</h1>
        <p className="detail-price">{price(item.salePrice ?? item.regularPrice)}{item.salePrice !== null && item.salePrice !== item.regularPrice && <del>{price(item.regularPrice)}</del>}</p>
        {item.shortDescription && <p className="intro">{item.shortDescription}</p>}
        <dl className="specs">{specs.filter(([, value]) => value).map(([label, value], index) => <Fragment key={index}><dt>{label}</dt><dd>{value}</dd></Fragment>)}</dl>
        {item.variants.length > 0 && <ul aria-label="ตัวเลือก">{item.variants.map((variant) => <li key={variant.id}>{variant.name} ({variant.sku}) · {availabilityLabels[variant.availability]}</li>)}</ul>}
        {item.description && <div className="prose"><p>{item.description}</p></div>}
        <div className="actions"><ContactButtons config={config} /></div>
        {!preview && <ShareButtons details={item.name + '\nSKU: ' + item.sku + '\n' + permalink} url={permalink} />}
      </article>
    </div>
    {nearby.length > 0 && <section className="section"><div className="section-title"><h2>{labels.products}ที่เกี่ยวข้อง</h2></div><div className="product-grid">{nearby.map((related) => <ProductCard key={related.id} item={related} />)}</div></section>}
  </div>;
}
