import { useState, type ReactNode } from 'react';
import { CheckCircle2, LoaderCircle } from 'lucide-react';
import { siteConfig } from '../config/site';
import { useLoad } from './client';

export const statusNames: Record<string, string> = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
export const localDate = (value: string) => new Intl.DateTimeFormat(siteConfig.locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: siteConfig.timeZone }).format(new Date(value));
export type Option = { id: string; name: string };
export type Media = Option & { url: string; alt: string; size: number; type: string; caption: string; filename: string; width: number | null; height: number | null };

export function Status({ error, success }: { error?: string; success?: string }) {
  return <>{error && <p className="alert error" role="alert">{error}</p>}{success && <p className="alert success" role="status"><CheckCircle2 size={18} aria-hidden="true" />{success}</p>}</>;
}
export function Loading() {
  return <p className="alert loading" role="status"><LoaderCircle size={18} aria-hidden="true" /> กำลังโหลด</p>;
}
export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <button className="button" disabled={busy}>{busy ? 'กำลังบันทึก…' : children}</button>;
}
export function Paging({ page, next, onPage }: { page: number; next: boolean; onPage: (page: number) => void }) {
  return <nav className="pagination" aria-label="หน้ารายการ">
    {page > 1 && <button className="button outline" type="button" onClick={() => onPage(page - 1)}>ก่อนหน้า</button>}
    <span>หน้า {page}</span>
    {next && <button className="button outline" type="button" onClick={() => onPage(page + 1)}>ถัดไป</button>}
  </nav>;
}
export function Empty({ children = 'ยังไม่มีรายการ' }: { children?: ReactNode }) {
  return <p className="empty-state">{children}</p>;
}
export function Options({ values }: { values: Record<string, string> }) {
  return <>{Object.entries(values).map(([value, name]) => <option value={value} key={value}>{name}</option>)}</>;
}

export function MediaPicker({ selected, setSelected }: { selected: string[]; setSelected: (next: string[]) => void }) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const state = useLoad<Media[]>('/admin/media?page=' + page + '&q=' + encodeURIComponent(query));
  const items = state.data ?? [];
  const move = (index: number, position: number) => {
    const next = [...selected];
    next.splice(position, 0, next.splice(index, 1)[0]);
    setSelected(next);
  };
  return <fieldset className="stack">
    <legend>รูปประกอบ ({selected.length})</legend>
    {selected.length > 0 && <ol className="section-order" aria-label="ลำดับรูปประกอบ">{selected.map((id, index) => <li key={id}>
      <img className="selected-thumbnail" src={'/images/' + id + '?preview=1&w=320'} alt="" />
      <span>{index === 0 ? 'รูปหลัก' : 'รูปที่ ' + (index + 1)}</span>
      {index > 0 && <button className="button outline" type="button" onClick={() => move(index, 0)}>ตั้งเป็นรูปหลัก</button>}
      <button className="button outline" type="button" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label={'เลื่อนรูปที่ ' + (index + 1) + ' ขึ้น'}>↑</button>
      <button className="button outline" type="button" disabled={index === selected.length - 1} onClick={() => move(index, index + 1)} aria-label={'เลื่อนรูปที่ ' + (index + 1) + ' ลง'}>↓</button>
    </li>)}</ol>}
    <label className="form-label">ค้นหารูปในคลัง<input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></label>
    {state.loading && <Loading />}
    {state.error && <Status error={state.error} />}
    {state.data && (items.length ? <div className="picker-grid">{items.map((item) => <label key={item.id} className="picker-item">
      <img src={item.url} alt="" loading="lazy" />
      <span><input type="checkbox" checked={selected.includes(item.id)} disabled={!selected.includes(item.id) && selected.length >= 16} onChange={(event) =>
        setSelected(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} /> {item.alt}</span>
    </label>)}</div> : <Empty>ยังไม่พบรูปในหน้านี้</Empty>)}
    <Paging page={page} next={state.data?.length === 50} onPage={setPage} />
    <a className="text-link" href="/admin/media" target="_blank" rel="noopener">เปิดคลังรูปในแท็บใหม่</a>
    <button className="button outline" type="button" onClick={state.refresh}>โหลดรายการรูปอีกครั้ง</button>
  </fieldset>;
}
