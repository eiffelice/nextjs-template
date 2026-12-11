import { useState, type SubmitEvent } from 'react';
import { Download } from 'lucide-react';
import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { field, message, post, request, useLoad } from './client';
import { Empty, Loading, localDate, Paging, Status, Submit } from './common';

type Redirect = { source: string; target: string };

export function RedirectManager() {
  const [page, setPage] = useState(1);
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const state = useLoad<Redirect[]>('/admin/redirects?page=' + page);
  async function change(row?: Redirect) {
    setBusy(true); setNotice(''); setError('');
    try {
      if (row) await request('/admin/redirects?source=' + encodeURIComponent(row.source), { method: 'DELETE' });
      else await request('/admin/redirects', post({ source, target }));
      state.refresh(); setSource(''); setTarget(''); setNotice(row ? 'ลบ Redirect แล้ว' : 'บันทึก Redirect แล้ว');
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <div className="stack">
    <form className="panel stack" onSubmit={(event) => { event.preventDefault(); void change(); }}>
      <div className="form-grid">
        <label className="form-label">เส้นทางเดิม<input placeholder="/products/old" required value={source} onChange={(event) => setSource(event.target.value)} /></label>
        <label className="form-label">ปลายทาง<input placeholder="/products/new" required value={target} onChange={(event) => setTarget(event.target.value)} /></label>
      </div><Submit busy={busy}>บันทึก Redirect ถาวร</Submit>
    </form>
    <Status error={error || state.error} success={notice} />
    {state.loading && <Loading />}
    {state.data?.length ? <div className="table-wrap"><table><thead><tr><th>เส้นทางเดิม</th><th>ปลายทาง</th><th>จัดการ</th></tr></thead>
      <tbody>{state.data.map((row) => <tr key={row.source}><td>{row.source}</td><td>{row.target}</td><td><div className="admin-tools">
        <button className="button outline" type="button" disabled={busy} onClick={() => { setSource(row.source); setTarget(row.target); }}>แก้ไข</button>
        <button className="button danger" type="button" disabled={busy} onClick={() => {
          if (window.confirm('ลบ Redirect ของ ' + row.source + ' หรือไม่?')) void change(row);
        }}>ลบ</button></div></td></tr>)}</tbody></table></div> : state.data && <Empty>ยังไม่มี Redirect</Empty>}
    <Paging page={page} onPage={setPage} next={state.data?.length === 50} />
  </div>;
}

type Report = { count: number; limit: number; brokenLinks: { href: string; label: string }[]; missingAlt: { id: string; name: string }[];
  missingImages: string[]; titles: { value: string; paths: string[] }[]; descriptions: { value: string; paths: string[] }[] };
export function SeoReport() {
  const [run, setRun] = useState(false);
  const report = useLoad<Report>(run ? '/admin/seo/report' : null);
  const data = report.data;
  return <section className="panel stack">
    <h2>ตรวจ SEO</h2>
    <div className="admin-tools">
      <button className="button outline" type="button" onClick={() => { setRun(true); report.refresh(); }}>ตรวจรายการล่าสุด</button>
      <a className="text-link" href="/admin/redirects">จัดการ Redirect</a>
    </div>
    <Status error={report.error} />
    {run && !data && !report.error && <Loading />}
    {data && <><p>ตรวจ {data.count} หน้า สูงสุด {data.limit} รายการต่อประเภท ตรวจลิงก์ภายในจากเมนู แบนเนอร์ และ Redirect</p>
      {([
        ['ลิงก์ภายในที่ควรตรวจสอบ', data.brokenLinks.map((row) => row.label + ' → ' + row.href)],
        ['รูปที่ขาด Alt Text', data.missingAlt.map((row) => row.name)],
        ['หน้าที่ไม่มีรูปสำหรับแชร์', data.missingImages],
        ['ชื่อหน้า SEO ซ้ำ', data.titles.map((row) => row.value + ' · ' + row.paths.join(', '))],
        ['คำอธิบาย SEO ซ้ำ', data.descriptions.map((row) => row.value + ' · ' + row.paths.join(', '))],
      ] as const).map(([title, items]) => <details key={title}><summary>{title} ({items.length})</summary>
        {items.length ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul> : <p>ไม่พบในผลตรวจรอบนี้</p>}
      </details>)}</>}
  </section>;
}

type BackupItem = { id: string; createdAt: string; size: number };
type BackupSummary = { createdAt: string; settings: number; redirects: number; restored: boolean };
export function BackupManager() {
  const [cursor, setCursor] = useState('');
  const backups = useLoad<{ items: BackupItem[]; cursor?: string }>('/admin/backups' + (cursor ? '?cursor=' + encodeURIComponent(cursor) : ''));
  const [preview, setPreview] = useState<{ id: string; result: BackupSummary }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  async function run(id?: string, commit = false) {
    setError(''); setNotice(''); setBusy(true);
    try {
      if (!id) {
        await request('/admin/backups', post({})); setCursor(''); backups.refresh();
        setNotice('สร้างชุดสำรองใน R2 แล้ว');
      } else {
        const result = await request<BackupSummary>('/admin/backups/' + id + '/restore', post({ commit }));
        if (!commit) setPreview({ id, result });
        else { setPreview(undefined); setNotice('กู้คืนการตั้งค่าและ Redirect แล้ว'); }
      }
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  function restore(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview && field(new FormData(event.currentTarget), 'confirm') === 'กู้คืน') void run(preview.id, true);
  }
  return <div className="stack">
    <section className="panel stack"><h2>สำรองการตั้งค่าและ Redirect</h2>
      <p>เก็บชุดสำรองใน R2 แบบส่วนตัว ผู้ดูแลสูงสุดสามารถตรวจตัวอย่างและกู้คืนได้</p>
      <div className="admin-tools"><button className="button" type="button" disabled={busy} onClick={() => void run()}>สร้างชุดสำรอง</button></div>
      <Status error={error || backups.error} success={notice} />
      {backups.loading && <Loading />}
      {backups.data?.items.length ? <ul>{backups.data.items.map((item) => <li key={item.id}>
        {localDate(item.createdAt)} · {Math.ceil(item.size / 1024)} KB <button className="button outline" type="button" disabled={busy} onClick={() => void run(item.id)}>ตรวจตัวอย่างการกู้คืน</button>
      </li>)}</ul> : backups.data && <Empty>ยังไม่มีชุดสำรอง</Empty>}
      <div className="admin-tools">{cursor && <button type="button" className="button outline" onClick={() => setCursor('')}>หน้าแรก</button>}
        {backups.data?.cursor && <button type="button" className="button outline" onClick={() => setCursor(backups.data!.cursor!)}>ถัดไป</button>}</div>
      {preview && <form className="panel stack" onSubmit={restore} key={preview.id}>
        <p>ชุดสำรองจาก {localDate(preview.result.createdAt)} จะแทนที่การตั้งค่า {preview.result.settings} ค่า และ Redirect {preview.result.redirects} รายการ</p>
        <label className="form-label">พิมพ์ “กู้คืน” เพื่อยืนยัน<input name="confirm" required pattern="กู้คืน" /></label>
        <div className="admin-tools"><Submit busy={busy}>ใช้ชุดสำรองนี้</Submit><button type="button" className="button outline" onClick={() => setPreview(undefined)}>ยกเลิก</button></div>
      </form>}
    </section>
    <section className="panel stack"><h2>ส่งออกข้อมูลเว็บไซต์</h2>
      <div className="admin-tools"><a className="button" href="/api/v1/admin/backup"><Download size={17} /> ส่งออกเนื้อหาและการตั้งค่า</a>{areaEnabled('products') && <a className="button outline" href="/api/v1/admin/products/csv">ส่งออก{siteConfig.labels.products} CSV</a>}</div>
      <p>การกู้ข้อมูลทั้งเว็บไซต์ใช้ชุดสำรอง D1 และสำเนาไฟล์ R2</p>
    </section>
  </div>;
}
