import { useState, type SubmitEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { siteConfig } from '../config/site';
import { availabilityLabels, price } from '../lib/site';
import { slugify, type ProductInput } from '../schemas/catalog';
import { SeoFields } from './SeoFields';
import { request, useLoad, field, message, optionalNumber, post } from './client';
import { Empty, Loading, MediaPicker, Options, Paging, Status, statusNames, Submit, type Option } from './common';

type ProductRow = Option & { sku: string; slug: string; status: string };
type LoadedProduct = Omit<ProductInput, 'mediaIds'> & { images: { id: string }[] };
type ReportRow = { row: number; sku: string; error?: string; imported?: boolean };
const noun = siteConfig.labels.products;
export function Products() {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkNotice, setBulkNotice] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [csv, setCsv] = useState('');
  const [rows, setRows] = useState<ReportRow[]>();
  const [busy, setBusy] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [error, setError] = useState('');
  const state = useLoad<ProductRow[]>('/admin/products?page=' + page + '&q=' + encodeURIComponent(query));
  async function applyBulk(input: Record<string, unknown>) {
    setBusy(true); setBulkNotice(''); setBulkError('');
    try {
      const { count } = await request<{ count: number }>('/admin/products/bulk', post({ ids: selected, ...input }));
      setSelected([]); state.refresh(); setBulkNotice('อัปเดต' + noun + ' ' + count + ' รายการแล้ว');
    } catch (failure) { setBulkError(message(failure)); } finally { setBusy(false); }
  }
  async function importProducts(commit: boolean) {
    setBusy(true);
    setError('');
    try {
      const data = await request<{ rows: ReportRow[] }>('/admin/products/csv', post({ csv, commit }));
      setRows(data.rows);
      setCommitted(commit);
      if (commit) state.refresh();
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <div className="stack">
    <div className="admin-tools"><a className="button" href="/admin/products/create"><Plus size={17} /> เพิ่ม{noun}</a>
      <a className="button outline" href="/api/v1/admin/products/csv">ดาวน์โหลด CSV</a>
      <label className="form-label">ค้นหาชื่อหรือ SKU<input value={query} type="search" onChange={(event) => { setQuery(event.target.value); setPage(1); setSelected([]); }} /></label>
    </div>
    <Status error={state.error || bulkError} success={bulkNotice} />
    {state.loading && <Loading />}
    {state.data && (state.data.length ? <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label={'เลือก' + noun + 'ทั้งหน้า'} checked={state.data.every(({ id }) => selected.includes(id))} onChange={(event) => setSelected(event.target.checked ? state.data!.map(({ id }) => id) : [])} /></th><th>{noun}</th><th>SKU</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
      <tbody>{state.data.map((item) => <tr key={item.id}><td><input type="checkbox" aria-label={'เลือก ' + item.name} checked={selected.includes(item.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} /></td><td>{item.name}</td><td>{item.sku}</td><td>{statusNames[item.status]}</td><td><a className="text-link" href={'/admin/products/' + item.id + '/edit'}>แก้ไข</a></td></tr>)}</tbody>
    </table></div> : <Empty>ยังไม่พบ{noun}</Empty>)}
    <Paging page={page} next={state.data?.length === 50} onPage={(next) => { setPage(next); setSelected([]); }} />
    {selected.length > 0 && <form className="panel stack" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const status = field(data, 'status');
      const availability = field(data, 'availability');
      const featured = field(data, 'featured');
      if (status || availability || featured) void applyBulk({ status: status || undefined, availability: availability || undefined,
        featured: featured ? featured === 'yes' : undefined });
      else setBulkError('กรุณาเลือกข้อมูลที่ต้องการแก้ไข');
    }}>
      <h2>แก้ไข {selected.length} รายการ</h2>
      <div className="form-grid">
        <label className="form-label">สถานะเผยแพร่<select name="status"><option value="">คงค่าเดิม</option><Options values={statusNames} /></select></label>
        <label className="form-label">ความพร้อมจำหน่าย<select name="availability"><option value="">คงค่าเดิม</option><Options values={availabilityLabels} /></select></label>
        <label className="form-label">{noun}แนะนำ<select name="featured"><option value="">คงค่าเดิม</option><option value="yes">แสดง</option><option value="no">ซ่อน</option></select></label>
      </div>
      <div className="admin-tools"><Submit busy={busy}>บันทึกรายการที่เลือก</Submit>
        <button className="button outline" type="button" disabled={busy} onClick={() => void applyBulk({ status: 'published' })}>เผยแพร่รายการที่เลือก</button>
        <button className="button danger" type="button" disabled={busy} onClick={() => {
          if (window.confirm('นำ' + noun + 'ที่เลือกออกจากแคตตาล็อกหรือไม่?')) void applyBulk({ remove: true });
        }}>ลบรายการที่เลือก</button></div>
    </form>}
    <section className="panel stack">
      <h2>นำเข้า{noun}จาก CSV</h2><p>ใช้หัวคอลัมน์จากไฟล์ที่ดาวน์โหลด ราคาอยู่ในหน่วย 1/100 ของ {siteConfig.currency} คุณสมบัติเขียนเป็น ชื่อ:ค่า คั่นด้วย | นำเข้าได้ครั้งละ 100 แถว</p>
      <label className="form-label">ไฟล์ CSV<input type="file" accept=".csv,text/csv" onChange={async (event) => {
        const file = event.target.files?.[0];
        setRows(undefined); setCommitted(false); setError(''); setCsv('');
        if (!file) return;
        if (file.size > 512000) { setError('ไฟล์มีขนาดเกิน 512 KB'); return; }
        try { setCsv(await file.text()); } catch (failure) { setError(message(failure)); }
      }} /></label>
      {csv && <div className="admin-tools"><button className="button outline" disabled={busy} onClick={() => void importProducts(false)}>ตรวจสอบและดูตัวอย่าง</button>
        {!committed && rows?.some((row) => !row.error) && <button className="button" disabled={busy} onClick={() => void importProducts(true)}>นำเข้าแถวที่ผ่านการตรวจสอบ</button>}</div>}
      <Status error={error} success={committed ? 'นำเข้าแล้ว ' + (rows?.filter((row) => row.imported).length ?? 0) + ' รายการ' : undefined} />
      {rows && (rows.length ? <ul>{rows.map((row) => <li key={row.row}>แถว {row.row} · {row.sku || 'ไม่มี SKU'} · {row.error || (row.imported ? 'นำเข้าแล้ว' : 'พร้อมนำเข้า')}</li>)}</ul> : <Empty>ไม่มีแถวข้อมูล</Empty>)}
    </section>
  </div>;
}

const initialVariant = { sku: '', name: '', availability: 'on-request' } as const;
export function ProductEdit({ id }: { id?: string }) {
  const product = useLoad<LoadedProduct>(id ? '/admin/products/' + id : null);
  const categories = useLoad<Option[]>('/admin/content/categories');
  const brands = useLoad<Option[]>('/admin/content/brands');
  if (product.error || categories.error || brands.error) return <Status error={product.error ?? categories.error ?? brands.error} />;
  if (id && !product.data || !categories.data || !brands.data) return <Loading />;
  return <ProductForm id={id} selected={product.data} categories={categories.data} brands={brands.data} />;
}

function ProductForm({ id, selected, categories, brands }: { id?: string; selected?: LoadedProduct; categories: Option[]; brands: Option[] }) {
  const [name, setName] = useState(selected?.name ?? '');
  const [shortDescription, setShortDescription] = useState(selected?.shortDescription ?? '');
  const [customSlug, setCustomSlug] = useState(selected?.slug ?? '');
  const [mediaIds, setMediaIds] = useState(selected?.images.map(({ id }) => id) ?? []);
  const [variants, setVariants] = useState(selected?.variants ?? []);
  const [attributes, setAttributes] = useState(selected?.attributes ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saved, setSaved] = useState<{ name: string; slug: string; status: string }>();
  const [preview, setPreview] = useState<{ sku: string; description: string; amount: number | null }>();
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const strings = Object.fromEntries(['sku', 'model', 'shortDescription', 'description', 'availability', 'status', 'seoTitle', 'seoDescription', 'canonicalUrl'].map((key) => [key, field(data, key)]));
    const money = (key: string) => { const value = optionalNumber(data, key); return value === null ? null : Math.round(value * 100); };
    const slug = customSlug || slugify(name);
    setError(''); setSuccess(''); setBusy(true);
    try {
      const input = { ...strings, name, slug, categoryId: field(data, 'categoryId') || null, brandId: field(data, 'brandId') || null,
        regularPrice: money('regularPrice'), salePrice: money('salePrice'),
        attributes, featured: data.has('featured'), noindex: data.has('noindex'), mediaIds, variants };
      const response = await request<{ id: string }>('/admin/products' + (id ? '/' + id : ''), post(input, id ? 'PUT' : 'POST'));
      setSaved({ name, slug, status: strings.status });
      if (!id) window.location.assign('/admin/products/' + response.id + '/edit?saved=1');
      else setSuccess('บันทึก' + noun + 'แล้ว');
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  async function archive() {
    if (!window.confirm('เก็บ' + noun + 'นี้และนำออกจากแคตตาล็อกหรือไม่?')) return;
    setBusy(true); setError(''); setSuccess('');
    try { await request('/admin/products/' + id, { method: 'DELETE' }); location.assign('/admin/products'); }
    catch (failure) { setError(message(failure)); setBusy(false); }
  }
  const published = saved ? saved.status === 'published' ? saved.slug : undefined : selected?.status === 'published' ? selected.slug : undefined;
  return <form className="stack" onSubmit={save}>
    <div className="admin-tools"><a href="/admin/products" className="text-link">← กลับไปหน้า{noun}</a>
      {id && <a className="text-link" href={'/admin/products/' + id + '/preview'} target="_blank" rel="noopener">เปิดตัวอย่างที่บันทึก</a>}
      {published && <a className="text-link" href={'/products/' + encodeURIComponent(published)} target="_blank" rel="noopener">เปิดหน้า{noun}ที่เผยแพร่</a>}</div>
    <Status error={error} success={success || (id && new URLSearchParams(location.search).has('saved') ? 'เพิ่ม' + noun + 'แล้ว' : undefined)} />
    <div className="panel stack">
      <h2>ข้อมูล{noun}</h2>
      <div className="form-grid">
        <label className="form-label">ชื่อ{noun}<input required maxLength={200} name="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="form-label">SKU<input required maxLength={200} name="sku" defaultValue={selected?.sku} /></label>
        <label className="form-label">Slug<input name="slug" value={customSlug} placeholder={slugify(name)} onChange={(event) => setCustomSlug(event.target.value)} /></label>
        <label className="form-label">รุ่น<input name="model" defaultValue={selected?.model} /></label>
        <label className="form-label">หมวดหมู่<select name="categoryId" defaultValue={selected?.categoryId ?? ''}><option value="">ไม่ระบุ</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="form-label">แบรนด์<select name="brandId" defaultValue={selected?.brandId ?? ''}><option value="">ไม่ระบุ</option>{brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="form-label">ราคาปกติ ({siteConfig.currency})<input name="regularPrice" type="number" min="0" step=".01" defaultValue={selected?.regularPrice == null ? '' : selected.regularPrice / 100} placeholder="สอบถามราคา" /></label>
        <label className="form-label">ราคาโปรโมชั่น ({siteConfig.currency})<input name="salePrice" type="number" min="0" step=".01" defaultValue={selected?.salePrice == null ? '' : selected.salePrice / 100} /></label>
        <label className="form-label">สถานะ{noun}<select name="availability" defaultValue={selected?.availability ?? 'on-request'}><Options values={availabilityLabels} /></select></label>
        <label className="form-label">เผยแพร่<select name="status" defaultValue={selected?.status ?? 'draft'}><Options values={statusNames} /></select></label>
      </div>
      <label><input type="checkbox" name="featured" defaultChecked={selected?.featured} /> {noun}แนะนำ</label>
      <label className="form-label">รายละเอียดสั้น<textarea rows={2} name="shortDescription" maxLength={500} value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} /></label>
      <label className="form-label">รายละเอียด{noun}<textarea rows={5} name="description" defaultValue={selected?.description} /></label>
    </div>
    <div className="panel stack"><h2>คุณสมบัติ</h2><p>ข้อมูลที่แสดงเป็นตารางในหน้ารายละเอียด เช่น ขนาด วัสดุ ระยะเวลา</p>
      {attributes.map((attribute, index) => <div key={index} className="form-grid variant attribute">
        <label className="form-label">ชื่อคุณสมบัติ<input required maxLength={200} value={attribute.label} onChange={(event) => setAttributes(attributes.map((row, position) => position === index ? { ...row, label: event.target.value } : row))} /></label>
        <label className="form-label">ค่า<input required maxLength={200} value={attribute.value} onChange={(event) => setAttributes(attributes.map((row, position) => position === index ? { ...row, value: event.target.value } : row))} /></label>
        <button type="button" className="button outline" onClick={() => setAttributes(attributes.filter((_, position) => position !== index))}>ลบคุณสมบัติ</button>
      </div>)}
      {attributes.length < 30 && <button type="button" className="button outline" onClick={() => setAttributes([...attributes, { label: '', value: '' }])}><Plus size={16} /> เพิ่มคุณสมบัติ</button>}
    </div>
    <div className="panel stack"><h2>รูปและตัวเลือก</h2><MediaPicker selected={mediaIds} setSelected={setMediaIds} />
      <fieldset className="stack"><legend>ตัวเลือกของ{noun}</legend>{variants.map((variant, index) => <div key={index} className="form-grid variant">
        <label className="form-label">SKU ตัวเลือก<input required value={variant.sku} onChange={(event) => setVariants(variants.map((row, position) => position === index ? { ...row, sku: event.target.value } : row))} /></label>
        <label className="form-label">ชื่อตัวเลือก<input required value={variant.name} onChange={(event) => setVariants(variants.map((row, position) => position === index ? { ...row, name: event.target.value } : row))} /></label>
        <label className="form-label">สถานะตัวเลือก<select value={variant.availability} onChange={(event) => setVariants(variants.map((row, position) => position === index ? { ...row, availability: event.target.value as typeof row.availability } : row))}><Options values={availabilityLabels} /></select></label>
        <button type="button" className="button outline" onClick={() => setVariants(variants.filter((_, position) => position !== index))}>ลบตัวเลือก</button>
      </div>)}
      {variants.length < 30 && <button type="button" className="button outline" onClick={() => setVariants([...variants, { ...initialVariant }])}><Plus size={16} /> เพิ่มตัวเลือก</button>}</fieldset>
    </div>
    <div className="panel stack"><h2>SEO</h2>
      <SeoFields title={selected?.seoTitle} description={selected?.seoDescription} canonicalUrl={selected?.canonicalUrl}
        noindex={selected?.noindex} fallbackTitle={name || 'ชื่อ' + noun} fallbackDescription={shortDescription}
        path={'/products/' + (customSlug || slugify(name))} titleLabel="ชื่อหน้า" descriptionLabel="คำอธิบายหน้า" />
    </div>
    {preview && <section className="panel stack" aria-label="ตัวอย่างก่อนบันทึก">
      <small>{preview.sku}</small><h2>{name || 'ชื่อ' + noun}</h2><strong>{price(preview.amount)}</strong>
      {mediaIds[0] && <img src={'/images/' + mediaIds[0] + '?preview=1'} alt="รูปหลักที่เลือก" width={320} />}
      {preview.description && <div className="prose"><p>{preview.description}</p></div>}
      {variants.length > 0 && <ul>{variants.map((variant, index) => <li key={index}>{variant.name} ({variant.sku})</li>)}</ul>}
    </section>}
    <div className="admin-tools"><Submit busy={busy}>บันทึก{noun}</Submit>
      <button type="button" className="button outline" onClick={(event) => {
        const form = event.currentTarget.form;
        if (preview || !form) { setPreview(undefined); return; }
        const data = new FormData(form);
        const amount = optionalNumber(data, 'salePrice') ?? optionalNumber(data, 'regularPrice');
        setPreview({ sku: field(data, 'sku'), description: field(data, 'description') || field(data, 'shortDescription'), amount: amount === null ? null : Math.round(amount * 100) });
      }}>{preview ? 'ปิดตัวอย่าง' : 'ดูตัวอย่าง'}</button>
      {id && <button type="button" disabled={busy} className="button danger" onClick={() => void archive()}><Trash2 size={16} /> เก็บ{noun}</button>}</div>
  </form>;
}
