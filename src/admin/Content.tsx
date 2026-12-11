import { useState, type SubmitEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { SeoFields } from './SeoFields';
import { slugify } from '../schemas/catalog';
import { request, useLoad, field, message, optionalNumber, post } from './client';
import { Empty, Loading, Options, Paging, Status, statusNames, Submit, type Media, type Option } from './common';

const { labels } = siteConfig;
export const contentNames: Record<string, string> = {
  categories: labels.categories, brands: labels.brands, promotions: labels.promotions, articles: labels.articles,
  'article-categories': 'หมวดหมู่' + labels.articles, banners: 'แบนเนอร์หน้าแรก', services: labels.services,
  reviews: labels.reviews, pages: 'หน้าเว็บไซต์',
};
type Row = Option & { slug: string; description: string; status: string; sortOrder: number; seoTitle: string; seoDescription: string; canonicalUrl: string; noindex: boolean;
  mediaId: string | null; startsAt?: string | null; endsAt?: string | null; productIds?: string[]; articleCategoryId?: string; consent?: boolean; link?: string };
const offsetMs = new Date('1970-01-01T00:00:00Z').getTime() - new Date('1970-01-01T00:00:00' + siteConfig.utcOffset).getTime();
const inSiteTime = (iso?: string | null) => iso ? new Date(new Date(iso).getTime() + offsetMs).toISOString().slice(0, 16) : '';
const inUtc = (local: string) => local ? new Date(local + ':00' + siteConfig.utcOffset).toISOString() : null;

export function Content({ kind }: { kind: string }) {
  const [selected, setSelected] = useState<Row | null>();
  const [page, setPage] = useState(1);
  const [banner, setBanner] = useState('');
  const state = useLoad<Row[]>('/admin/content/' + kind + '?page=' + page);
  return <div className="stack">
    <div className="admin-tools"><button className="button" onClick={() => { setSelected(null); setBanner(''); }}><Plus size={16} /> เพิ่ม{contentNames[kind]}</button>
      {kind === 'articles' && <a className="text-link" href="/admin/article-categories">จัดการหมวดหมู่{labels.articles}</a>}
      {selected !== undefined && <button type="button" className="button outline" onClick={() => setSelected(undefined)}>กลับไปรายการ</button>}</div>
    <Status error={state.error} success={banner} />
    {selected !== undefined ? <ContentForm key={kind + (selected?.id ?? 'new')} kind={kind} selected={selected} onSaved={(notice) => {
      state.refresh(); setSelected(undefined); setBanner(notice);
    }} /> : <>
      {state.loading && <Loading />}
      {state.data && (state.data.length ? <div className="table-wrap"><table><thead><tr><th>ชื่อ</th><th>สถานะ</th><th>ลำดับ</th><th>จัดการ</th></tr></thead>
        <tbody>{state.data.map((item) => <tr key={item.id}><td>{item.name}</td><td>{statusNames[item.status]}</td><td>{item.sortOrder}</td><td><button type="button" className="button outline" onClick={() => { setSelected(item); setBanner(''); }}>แก้ไข</button></td></tr>)}</tbody>
      </table></div> : <Empty />)}
      <Paging page={page} next={state.data?.length === 50} onPage={setPage} />
    </>}
  </div>;
}

function ContentForm({ kind, selected, onSaved }: { kind: string; selected: Row | null; onSaved: (message: string) => void }) {
  const [name, setName] = useState(selected?.name ?? '');
  const [slug, setSlug] = useState(selected?.slug ?? '');
  const [mediaId, setMediaId] = useState(selected?.mediaId ?? '');
  const [text, setText] = useState(selected?.description ?? '');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [chosenProducts, setChosenProducts] = useState(selected?.productIds ?? []);
  const [productQuery, setProductQuery] = useState('');
  const media = useLoad<Media[]>('/admin/media');
  const products = useLoad<Option[]>(kind === 'promotions' && areaEnabled('products') ? '/admin/products?q=' + encodeURIComponent(productQuery) : null);
  const articleCategories = useLoad<Option[]>(kind === 'articles' ? '/admin/content/article-categories' : null);
  const base = '/admin/content/' + kind;
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const input = { name, slug: slug || slugify(name), description: text,
        status: field(form, 'status'), sortOrder: optionalNumber(form, 'sortOrder') ?? 0, mediaId: mediaId || null,
        seoTitle: field(form, 'seoTitle'), seoDescription: field(form, 'seoDescription'), canonicalUrl: field(form, 'canonicalUrl'), noindex: form.has('noindex'),
        ...(kind === 'reviews' ? { consent: form.has('consent') } : {}),
        ...(kind === 'articles' ? { articleCategoryId: field(form, 'articleCategoryId') || null } : {}),
        ...(kind === 'banners' ? { link: field(form, 'link') } : {}),
        ...(kind === 'promotions' ? { startsAt: inUtc(field(form, 'startsAt')), endsAt: inUtc(field(form, 'endsAt')), productIds: chosenProducts } : {}),
      };
      await request(base + (selected ? '/' + selected.id : ''), post(input, selected ? 'PUT' : 'POST'));
      onSaved('บันทึกแล้ว');
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  async function archive() {
    if (!selected || !window.confirm('เก็บรายการนี้หรือไม่?')) return;
    setBusy(true); setError('');
    try { await request(base + '/' + selected.id, { method: 'DELETE' }); onSaved('เก็บรายการแล้ว'); }
    catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <form onSubmit={save} className="panel stack">
    <Status error={error || media.error || products.error || articleCategories.error} />
    <div className="form-grid">
      <label className="form-label">ชื่อ<input maxLength={200} required value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="form-label">Slug<input value={slug} placeholder={slugify(name)} onChange={(event) => setSlug(event.target.value)} /></label>
      <label className="form-label">สถานะ<select name="status" defaultValue={selected?.status ?? 'draft'}><Options values={statusNames} /></select></label>
      <label className="form-label">ลำดับ<input type="number" name="sortOrder" min="0" max="10000" defaultValue={selected?.sortOrder ?? 0} /></label>
      <label className="form-label">รูปภาพ<select value={mediaId} onChange={(event) => setMediaId(event.target.value)}><option value="">ไม่ระบุ</option>
        {mediaId && !media.data?.some((row) => row.id === mediaId) && <option value={mediaId}>รูปที่เลือกไว้</option>}
        {media.data?.map((row) => <option key={row.id} value={row.id}>{row.alt}</option>)}</select></label>
    </div>
    <label className="form-label">เนื้อหา<textarea rows={5} value={text} maxLength={20000} onChange={(event) => setText(event.target.value)} /></label>
    {['pages', 'articles', 'categories', 'brands'].includes(kind) && <SeoFields title={selected?.seoTitle} description={selected?.seoDescription}
      canonicalUrl={selected?.canonicalUrl} noindex={selected?.noindex} fallbackTitle={name} fallbackDescription={text}
      path={(({ articles: '/blog/', categories: '/category/', brands: '/brands/' } as Record<string, string>)[kind] ?? '/') + (slug || slugify(name))} />}
    {kind === 'banners' && <label className="form-label">ลิงก์จากแบนเนอร์<input name="link" maxLength={500} defaultValue={selected?.link} placeholder="/contact" /></label>}
    {kind === 'reviews' && <label><input type="checkbox" name="consent" defaultChecked={selected?.consent} /> เจ้าของความเห็นอนุญาตให้เผยแพร่แล้ว</label>}
    {kind === 'articles' && <label className="form-label">หมวดหมู่{labels.articles}<select name="articleCategoryId" defaultValue={selected?.articleCategoryId ?? ''}>
      <option value="">ไม่ระบุ</option>{articleCategories.data?.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
    {kind === 'promotions' && <>
      <div className="form-grid"><label className="form-label">เริ่ม (UTC{siteConfig.utcOffset})<input name="startsAt" type="datetime-local" defaultValue={inSiteTime(selected?.startsAt)} /></label>
        <label className="form-label">สิ้นสุด (UTC{siteConfig.utcOffset})<input name="endsAt" type="datetime-local" defaultValue={inSiteTime(selected?.endsAt)} /></label></div>
      {areaEnabled('products') && <fieldset className="stack"><legend>{labels.products}ที่ร่วมรายการ ({chosenProducts.length})</legend>
        <label className="form-label">ค้นหา{labels.products}<input value={productQuery} onChange={(event) => setProductQuery(event.target.value)} /></label>
        {products.data?.map((product) => <label key={product.id}><input type="checkbox" checked={chosenProducts.includes(product.id)}
          onChange={(event) => setChosenProducts(event.target.checked ? [...chosenProducts, product.id] : chosenProducts.filter((id) => id !== product.id))} /> {product.name}</label>)}
      </fieldset>}
    </>}
    {preview && <section className="panel prose" aria-label="ตัวอย่างเนื้อหา"><h2>{name || 'ชื่อรายการ'}</h2>{mediaId && <img width={320} src={'/images/' + mediaId + '?preview=1'} alt="" />}<p>{text}</p></section>}
    <div className="admin-tools"><Submit busy={busy}>บันทึก</Submit><button type="button" className="button outline" onClick={() => setPreview(!preview)}>{preview ? 'ปิดตัวอย่าง' : 'เปิดดูตัวอย่าง'}</button>
      {selected && <button type="button" disabled={busy} className="button danger" onClick={() => void archive()}><Trash2 size={16} /> เก็บรายการ</button>}</div>
  </form>;
}
