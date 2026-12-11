'use client';

import { useState, type SubmitEvent } from 'react';
import { field, message, post, request, useLoad } from './client';
import { Empty, Loading, localDate, Options, Paging, Status, Submit } from './common';

const roleNames = { SUPER_ADMIN: 'ผู้ดูแลระบบสูงสุด', ADMIN: 'ผู้ดูแล', EDITOR: 'ผู้แก้ไขเนื้อหา' };
type User = { id: string; name: string; email: string; role: keyof typeof roleNames; active: boolean };
export function Login({ setup }: { setup: boolean }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = field(form, 'email');
    const password = String(form.get('password') ?? '');
    setError(''); setBusy(true);
    try {
      if (setup) {
        await request('/auth/bootstrap', { ...post({ email, password, name: field(form, 'name') }), headers: { 'X-Bootstrap-Token': field(form, 'bootstrap') } });
      }
      await request('/auth/login', post({ email, password }));
      location.assign('/admin/dashboard');
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="stack login-form">
    <h1>{setup ? 'ตั้งค่าผู้ดูแลคนแรก' : 'เข้าสู่ระบบหลังบ้าน'}</h1>
    <Status error={error} />
    {setup && <label className="form-label">ชื่อผู้ดูแล<input name="name" required maxLength={100} autoComplete="name" /></label>}
    <label className="form-label">อีเมล<input type="email" name="email" required maxLength={200} autoComplete="username" /></label>
    <label className="form-label">รหัสผ่าน<input type="password" name="password" required minLength={setup ? 15 : 1} maxLength={128} autoComplete={setup ? 'new-password' : 'current-password'} /></label>
    {setup && <label className="form-label">โทเคนสำหรับตั้งค่าระบบ<input name="bootstrap" type="password" required autoComplete="off" minLength={32} /></label>}
    <Submit busy={busy}>{setup ? 'สร้างบัญชีและเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}</Submit>
  </form>;
}

export function Password() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const current = String(form.get('current') ?? '');
    const password = String(form.get('password') ?? '');
    if (password !== String(form.get('confirm') ?? '')) { setError('รหัสผ่านใหม่ไม่ตรงกัน'); return; }
    setBusy(true); setError('');
    try { await request('/auth/password', post({ current, password })); location.assign('/admin/login'); }
    catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <form className="panel stack" onSubmit={submit}>
    <p>เมื่อเปลี่ยนรหัสผ่าน ระบบจะให้เข้าสู่ระบบใหม่บนอุปกรณ์ทั้งหมด</p><Status error={error} />
    <label className="form-label">รหัสผ่านปัจจุบัน<input name="current" type="password" autoComplete="current-password" required /></label>
    <label className="form-label">รหัสผ่านใหม่ (อย่างน้อย 15 ตัว)<input name="password" type="password" autoComplete="new-password" minLength={15} maxLength={128} required /></label>
    <label className="form-label">ยืนยันรหัสผ่านใหม่<input name="confirm" type="password" autoComplete="new-password" minLength={15} maxLength={128} required /></label>
    <Submit busy={busy}>เปลี่ยนรหัสผ่าน</Submit>
  </form>;
}

export function Users({ currentUser }: { currentUser: string }) {
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const state = useLoad<User[]>('/admin/users?page=' + page);
  async function save(event: SubmitEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = id ? { role: field(data, 'role'), active: data.has('active') } : {
      name: field(data, 'name'), email: field(data, 'email'), password: String(data.get('password') ?? ''), role: field(data, 'role'),
    };
    setBusy(true); setError(''); setSuccess('');
    try {
      await request('/admin/users' + (id ? '/' + id : ''), post(input, id ? 'PATCH' : 'POST'));
      if (!id) form.reset();
      state.refresh(); setSuccess(id ? 'ปรับสิทธิ์แล้ว' : 'สร้างบัญชีแล้ว');
    } catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <div className="stack"><Status error={error || state.error} success={success} />
    <form className="panel stack" onSubmit={(event) => void save(event)}><h2>เพิ่มบัญชี</h2>
      <div className="form-grid">
        <label className="form-label">ชื่อ<input name="name" maxLength={100} required /></label>
        <label className="form-label">อีเมล<input name="email" type="email" required /></label>
        <label className="form-label">รหัสผ่านอย่างน้อย 15 ตัว<input name="password" type="password" autoComplete="new-password" required minLength={15} maxLength={128} /></label>
        <label className="form-label">สิทธิ์<select name="role" defaultValue="EDITOR"><Options values={roleNames} /></select></label>
      </div><Submit busy={busy}>สร้างบัญชี</Submit>
    </form>
    {state.loading && <Loading />}
    {state.data && (state.data.length ? <div className="stack">{state.data.map((user) => <form key={user.id + user.role + user.active} className="panel admin-tools" onSubmit={(event) => void save(event, user.id)}>
      <p><strong>{user.name}</strong><br /><small>{user.email}</small></p>
      {user.id === currentUser ? <p>{roleNames[user.role]} · บัญชีของคุณ</p> : <>
        <label className="form-label">สิทธิ์ {user.name}<select name="role" defaultValue={user.role}><Options values={roleNames} /></select></label>
        <label><input type="checkbox" name="active" defaultChecked={user.active} /> เปิดใช้งาน</label>
        <Submit busy={busy}>อัปเดตบัญชี</Submit></>}
    </form>)}</div> : <Empty />)}
    <Paging page={page} next={state.data?.length === 50} onPage={setPage} />
  </div>;
}

type Log = { id: string; action: string; resource: string; resourceId: string; userId: string | null; createdAt: string };
export function Audit() {
  const [page, setPage] = useState(1);
  const state = useLoad<Log[]>('/admin/audit-logs?page=' + page);
  return <section className="stack"><Status error={state.error} />{state.loading && <Loading />}
    {state.data && (state.data.length ? <div className="table-wrap"><table><thead><tr><th>วันที่และเวลา</th><th>การทำรายการ</th><th>หมวด</th><th>ผู้ดำเนินการ</th></tr></thead>
      <tbody>{state.data.map((row) => <tr key={row.id}><td>{localDate(row.createdAt)}</td><td>{row.action}</td><td>{row.resource}</td><td>{row.userId ?? 'ระบบ'}</td></tr>)}</tbody>
    </table></div> : <Empty>ยังไม่มีประวัติการทำรายการ</Empty>)}
    <Paging page={page} next={state.data?.length === 50} onPage={setPage} />
  </section>;
}

export function Logout() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function logout() {
    setError(''); setBusy(true);
    try { await request('/auth/logout', { method: 'POST' }); location.assign('/admin/login'); }
    catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  return <><button type="button" disabled={busy} className="button outline" onClick={() => void logout()}>{busy ? 'กำลังออกจากระบบ…' : 'ออกจากระบบ'}</button><Status error={error} /></>;
}
