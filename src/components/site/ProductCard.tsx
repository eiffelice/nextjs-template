import { ArrowRight, Image as ImageIcon } from 'lucide-react';
import { price } from '@/lib/site';
import type { listProducts } from '@/server/catalog';

export function ProductCard({ item }: { item: Awaited<ReturnType<typeof listProducts>>['items'][number] }) {
  const photo = item.images[0];
  const href = '/products/' + encodeURIComponent(item.slug);
  return <article className="product-card">
    <a href={href} className="product-photo" aria-label={item.name}>
      {photo ? <img src={photo.url} srcSet={photo.sources.length ? photo.sources.map(({ width, url }) => url + ' ' + width + 'w').join(', ') : undefined} sizes="(max-width: 560px) 46vw, (max-width: 1000px) 30vw, 280px" alt={photo.alt} width="560" height="420" loading="lazy" />
        : <span className="photo-placeholder"><ImageIcon size={40} aria-hidden="true" /><small>ยังไม่มีรูปภาพ</small></span>}
    </a>
    <div className="product-copy">
      <small>{item.sku}</small>
      <h3><a href={href}>{item.name}</a></h3>
      {item.shortDescription && <p>{item.shortDescription}</p>}
      <div className="card-bottom"><strong>{price(item.salePrice ?? item.regularPrice)}</strong>{item.salePrice !== null && item.salePrice !== item.regularPrice && <del>{price(item.regularPrice)}</del>}<ArrowRight size={16} aria-hidden="true" /></div>
    </div>
  </article>;
}
