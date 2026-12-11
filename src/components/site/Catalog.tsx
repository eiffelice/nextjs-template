import { ChevronDown, ChevronRight, Grid2X2, List, Search } from 'lucide-react';
import { brands as brandTable, categories as categoryTable } from '../../../database/schema';
import { areaEnabled } from '@/config/modules';
import { siteConfig } from '@/config/site';
import { availabilityLabels, type SiteSettings } from '@/lib/site';
import { catalogQuery } from '@/schemas/catalog';
import { listCatalogOptions, listProducts } from '@/server/catalog';
import { runtime } from '@/server/runtime';
import { ContactButtons } from './ContactButtons';
import { ProductCard } from './ProductCard';

type Props = { title: string; intro?: string; category?: string; brand?: string; config: SiteSettings; hasProducts: boolean; path: string; search: string };

/** Prices are typed in whole currency units and stored in 1/100 units. */
function toMinor(value?: string) {
  if (!value || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return undefined;
  const [whole, fraction = ''] = value.split('.');
  return String(Number(whole) * 100 + Number(fraction.padEnd(2, '0')));
}

export async function Catalog({ title, intro, category, brand, config, hasProducts, path, search }: Props) {
  const { labels, currency } = siteConfig;
  const query = new URLSearchParams(search);
  const params = Object.fromEntries(query);
  const filters = catalogQuery.parse({ ...params, min: toMinor(params.minPrice) ?? params.min, max: toMinor(params.maxPrice) ?? params.max,
    category: category ?? params.category, brand: brand ?? params.brand });
  const { db } = runtime();
  const [result, categories, brands] = hasProducts ? await Promise.all([
    listProducts(db, filters), category ? [] : listCatalogOptions(db, categoryTable),
    brand || !areaEnabled('brands') ? [] : listCatalogOptions(db, brandTable),
  ]) : [null, [], []] as const;
  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return path + (next.size ? '?' + next : '');
  };
  const pageCount = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const advancedActive = Boolean(filters.availability || filters.featured || filters.promotion || filters.sort !== 'latest');
  const sorts = [['latest', 'ใหม่ล่าสุด'], ['name', 'ชื่อ'], ['price-asc', 'ราคาต่ำไปสูง'], ['price-desc', 'ราคาสูงไปต่ำ']];
  return <>
    <div className="page-banner"><div className="container">
      <nav className="crumb" aria-label="เส้นทางหน้า"><a href="/">หน้าหลัก</a><ChevronRight size={14} aria-hidden="true" /><span>{title}</span></nav>
      <h1>{title}</h1>{hasProducts && intro && <p>{intro}</p>}
    </div></div>
    {result ? <div className="container catalog-layout">
      <form className="filters" action={path} method="get" key={search}>
        <h2>ค้นหาและกรอง</h2>
        <label>ค้นหา{labels.products}<input name="q" type="search" placeholder="ชื่อ รุ่น หรือ SKU" defaultValue={filters.q} maxLength={100} /></label>
        {!category && categories.length > 0 && <label>{labels.categories}<select name="category" defaultValue={filters.category ?? ''}><option value="">ทั้งหมด</option>{categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>}
        {!brand && brands.length > 0 && <label>{labels.brands}<select name="brand" defaultValue={filters.brand ?? ''}><option value="">ทั้งหมด</option>{brands.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>}
        <div className="pair"><label>ต่ำสุด ({currency})<input type="number" name="minPrice" min="0" max="9999999.99" step=".01" defaultValue={filters.min !== undefined ? filters.min / 100 : ''} /></label>
          <label>สูงสุด ({currency})<input type="number" name="maxPrice" min="0" max="9999999.99" step=".01" defaultValue={filters.max !== undefined ? filters.max / 100 : ''} /></label></div>
        <details className="filters-more" open={advancedActive}>
          <summary>ตัวกรองเพิ่มเติม <ChevronDown size={17} aria-hidden="true" /></summary>
          <div className="filters-fields">
            <label>สถานะ<select name="availability" defaultValue={filters.availability ?? ''}><option value="">ทั้งหมด</option>{Object.entries(availabilityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label>เรียงตาม<select name="sort" defaultValue={filters.sort}>{sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="filter-choice"><input name="featured" type="checkbox" value="1" defaultChecked={!!filters.featured} /> {labels.products}แนะนำ</label>
            {areaEnabled('promotions') && <label className="filter-choice"><input name="promotion" type="checkbox" value="1" defaultChecked={!!filters.promotion} /> ร่วม{labels.promotions}</label>}
          </div>
        </details>
        <input type="hidden" name="view" value={filters.view} />
        <button className="button"><Search size={16} aria-hidden="true" /> ค้นหา</button>
        <a className="text-link" href={path}>ล้างตัวกรอง</a>
      </form>
      <div>
        <div className="results-bar"><p>พบ {result.total} รายการ</p>{result.items.length > 0 && <div>
          <a className="icon-button" href={href({ view: 'grid' })} aria-label="แสดงแบบตาราง" aria-current={filters.view === 'grid' ? 'true' : undefined}><Grid2X2 size={19} aria-hidden="true" /></a>
          <a className="icon-button" href={href({ view: 'list' })} aria-label="แสดงแบบรายการ" aria-current={filters.view === 'list' ? 'true' : undefined}><List size={20} aria-hidden="true" /></a>
        </div>}</div>
        {result.items.length ? <div className={'product-grid' + (filters.view === 'list' ? ' list' : '')}>{result.items.map((item) => <ProductCard key={item.id} item={item} />)}</div> :
          <div className="empty-state"><h2>ไม่พบ{labels.products}</h2><p>ลองเปลี่ยนคำค้นหรือล้างตัวกรอง</p><div className="actions"><a className="button outline" href={category || brand ? '/products' : path}>{category || brand ? 'ดูทั้งหมด' : 'ล้างตัวกรอง'}</a></div></div>}
        {(pageCount > 1 || filters.page > 1) && <nav className="pagination" aria-label="หน้าผลการค้นหา">
          {filters.page > 1 && <a className="button outline" href={href({ page: String(Math.min(pageCount, filters.page - 1)) })}>ก่อนหน้า</a>}
          <span>หน้า {filters.page} จาก {pageCount}</span>
          {filters.page < pageCount && <a className="button outline" href={href({ page: String(filters.page + 1) })}>ถัดไป</a>}
        </nav>}
      </div>
    </div> : <section className="container section">
      <div className="empty-state catalog-empty">
        <h2>ยังไม่มี{labels.products}ออนไลน์</h2>
        <p>ติดต่อเราเพื่อสอบถามรายละเอียดเพิ่มเติม</p>
        <div className="actions"><ContactButtons config={config} /></div>
      </div>
    </section>}
  </>;
}
