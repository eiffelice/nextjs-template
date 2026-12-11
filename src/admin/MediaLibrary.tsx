import { useState, type SubmitEvent } from 'react';
import { Empty, Loading, Paging, Status, type Media } from './common';
import { siteConfig } from '../config/site';
import { ImageUpload } from './ImageUpload';
import { field, message, post, request, useLoad } from './client';

export function MediaLibrary({ canDelete }: { canDelete: boolean }) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setError] = useState('');
  const state = useLoad<Media[]>('/admin/media?page=' + page + '&q=' + encodeURIComponent(query));
  const [referenceId, setReferenceId] = useState('');
  const references = useLoad<{ resource: string; id: string }[]>(referenceId ? '/admin/media/' + referenceId + '/references' : null);
  const [inspectOrphans, setInspectOrphans] = useState(false);
  const orphans = useLoad<{ id: string; name: string }[]>(inspectOrphans ? '/admin/media/orphans' : null);
  async function cleanup() {
    if (!window.confirm('ลบไฟล์ที่ถูกนำออกจากคลังมาเกิน 30 วันออกจาก R2 หรือไม่?')) return;
    setError(''); setNotice('');
    try {
      const { purged } = await request<{ purged: number }>('/admin/media/cleanup', post({}));
      setNotice('ลบไฟล์ถาวรแล้ว ' + purged + ' รายการ');
    } catch (failure) { setError(message(failure)); }
  }
  async function update(event: SubmitEvent<HTMLFormElement>, item: Media) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(''); setNotice('');
    try { await request('/admin/media/' + item.id, post({ alt: field(form, 'alt'), caption: field(form, 'caption') }, 'PATCH')); state.refresh(); setNotice('บันทึกคำอธิบายรูปแล้ว'); }
    catch (failure) { setError(message(failure)); }
  }
  async function archive(id: string) {
    if (!window.confirm('นำรูปนี้ออกจากคลังหรือไม่?')) return;
    setError(''); setNotice('');
    try { await request('/admin/media/' + id, { method: 'DELETE' }); state.refresh(); orphans.refresh(); setNotice('นำรูปออกจากคลังแล้ว'); }
    catch (failure) { setError(message(failure)); }
  }
  return <div className="stack">
    <ImageUpload onUploaded={state.refresh} />
    <label className="form-label">ค้นหาชื่อไฟล์หรือคำอธิบาย<input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
    <Status error={state.error || actionError || references.error || orphans.error} success={notice} />
    {canDelete && <section className="panel stack"><h2>ตรวจรูปที่ไม่ได้ใช้งาน</h2>
      <div className="admin-tools"><button className="button outline" type="button" onClick={() => { setInspectOrphans(true); orphans.refresh(); }}>ค้นหารูปที่ไม่ได้ใช้เกิน 30 วัน</button>
        <button className="button danger" type="button" onClick={() => void cleanup()}>ลบไฟล์ที่พักไว้เกิน 30 วัน</button></div>
      {orphans.data && (orphans.data.length ? <ul>{orphans.data.map(({ id, name }) => <li key={id}>{name} <button className="button outline" type="button" onClick={() => void archive(id)}>นำออกจากคลัง</button></li>)}</ul> : <Empty>ไม่พบรูปที่เข้าเงื่อนไข</Empty>)}
    </section>}
    {state.loading && <Loading />}
    {state.data && (state.data.length > 0 ? <div className="manage-images">{state.data.map((item) => <article key={item.id} className="panel stack">
      <a href={item.url} target="_blank" rel="noopener"><img src={item.url} alt={item.alt} loading="lazy" /></a>
      <p><strong>{item.name}</strong><br /><small>{Math.ceil(item.size / 1024)} KB</small></p>
      <form className="stack" onSubmit={(event) => void update(event, item)}>
        <label className="form-label">คำอธิบายรูป<input name="alt" defaultValue={item.alt} required maxLength={240} /></label>
        <label className="form-label">คำบรรยายภาพ<input name="caption" defaultValue={item.caption} maxLength={400} /></label>
        <button className="button outline">บันทึกคำอธิบาย</button>
      </form>
      <button className="button outline" type="button" onClick={() => { setReferenceId(referenceId === item.id ? '' : item.id); references.refresh(); }}>ตรวจตำแหน่งที่ใช้รูป</button>
      {referenceId === item.id && (references.data?.length ? <ul>{references.data.map(({ resource, id }) =>
        <li key={resource + id}>{resource === 'products' ? <a className="text-link" href={'/admin/products/' + id + '/edit'}>{siteConfig.labels.products} {id}</a> : resource + ' · ' + id}</li>)}</ul> : <p>ยังไม่พบรายการเชื่อมโยง</p>)}
      {canDelete && <button className="button danger" onClick={() => void archive(item.id)}>นำออกจากคลัง</button>}
    </article>)}</div> : <Empty>ไม่พบรูปภาพ</Empty>)}
    <Paging page={page} next={state.data?.length === 50} onPage={setPage} />
  </div>;
}
