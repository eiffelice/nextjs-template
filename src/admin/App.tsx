'use client';

import { ExternalLink, Plus } from 'lucide-react';
import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { Audit, Password, Users } from './Account';
import { Content, contentNames } from './Content';
import { BackupManager, RedirectManager, SeoReport } from './Management';
import { MediaLibrary } from './MediaLibrary';
import { Products, ProductEdit } from './Products';
import { Settings } from './Settings';
import { Empty, Loading, localDate, Status } from './common';
import { useLoad } from './client';

type Props = { area: string; id?: string; view?: string; userId: string; canManage: boolean; superAdmin: boolean };
type Summary = { total: number; published: number; draft: number; unavailable: number; promotions: number; articles: number;
  history: { action: string; resource: string; createdAt: string }[]; status: string };

function Dashboard({ canManage }: { canManage: boolean }) {
  const state = useLoad<Summary>('/admin/dashboard');
  const health = useLoad<{ status: string }>('/health');
  if (state.error) return <Status error={state.error} />;
  if (!state.data) return <Loading />;
  const { labels } = siteConfig;
  const summary = [
    ...(areaEnabled('products') ? [[labels.products + 'ทั้งหมด', state.data.total], ['เผยแพร่แล้ว', state.data.published],
      ['ฉบับร่าง', state.data.draft], ['ไม่พร้อมจำหน่าย', state.data.unavailable]] : []),
    ...(areaEnabled('promotions') ? [[labels.promotions + 'ปัจจุบัน', state.data.promotions]] : []),
    ...(areaEnabled('articles') ? [[labels.articles, state.data.articles]] : []),
  ];
  return <div className="stack">
    <div className="stat-grid">{summary.map(([label, value]) => <div key={label} className="panel stat"><span>{label}</span><strong>{value}</strong></div>)}</div>
    <section className="panel stack"><h2>สถานะระบบ</h2>
      <p>{health.loading ? 'กำลังตรวจสอบบริการ' : health.error || health.data?.status !== 'ok' ? 'ตรวจสอบการเชื่อมต่อฐานข้อมูลหรือคลังรูป' : 'ฐานข้อมูลและคลังรูปเชื่อมต่อได้'}</p></section>
    <section className="panel stack"><h2>ทางลัด</h2><div className="admin-tools">
      {canManage && areaEnabled('products') && <a className="button" href="/admin/products/create"><Plus size={16} /> เพิ่ม{labels.products}</a>}
      <a className="button outline" href="/admin/media">คลังรูป</a>
      <a className="button outline" href="/" target="_blank" rel="noopener">เปิดหน้าเว็บไซต์ <ExternalLink size={15} /></a>
    </div></section>
    {canManage && <section className="panel stack"><h2>ประวัติการแก้ไขล่าสุด</h2>
      {state.data.history.length ? <ul>{state.data.history.map((item, index) => <li key={index}>{localDate(item.createdAt)} · {item.action} · {item.resource}</li>)}</ul> : <Empty>ยังไม่มีประวัติ</Empty>}
    </section>}
  </div>;
}

export default function App({ area, id, view, userId, canManage, superAdmin }: Props) {
  if (area === 'dashboard') return <Dashboard canManage={canManage} />;
  if (area === 'products') return view ? <ProductEdit id={id} /> : <Products />;
  if (area === 'media') return <MediaLibrary canDelete={canManage} />;
  if (Object.hasOwn(contentNames, area)) return <Content kind={area} />;
  if (area === 'redirects') return <RedirectManager />;
  if (area === 'seo') return <div className="stack"><Settings area={area} superAdmin={superAdmin} /><SeoReport /></div>;
  if (['homepage', 'settings', 'navigation', 'footer'].includes(area)) return <Settings area={area} superAdmin={superAdmin} />;
  if (area === 'users') return <Users currentUser={userId} />;
  if (area === 'audit-logs') return <Audit />;
  if (area === 'account') return <Password />;
  if (area === 'backup') return <BackupManager />;
  return <Empty>ไม่พบหน้านี้</Empty>;
}
