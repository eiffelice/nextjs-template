import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { users } from '../../../../database/schema';
import { Login, Logout } from '@/admin/Account';
import App from '@/admin/App';
import { adminPages } from '@/admin/menu';
import { siteConfig } from '@/config/site';
import { canAccess } from '@/server/auth';
import { currentAccount, siteData } from '@/server/page-data';
import { runtime } from '@/server/runtime';

type Props = { params: Promise<{ path?: string[] }> };

async function resolve({ params }: Props) {
  const segments = (await params).path ?? [];
  const [area = '', part, verb] = segments;
  const authPage = area === 'login' || area === 'setup';
  const view = area === 'products' && part && segments.length <= 3
    ? part === 'create' && !verb ? 'create' : verb === 'edit' && /^[\da-f-]{36}$|^dev-[a-z-]+$/i.test(part) ? 'edit' : undefined
    : undefined;
  const page = adminPages.find(([path]) => path === area);
  const unknown = (!page && !authPage) || (!!part && !view);
  const noun = siteConfig.labels.products;
  const title = area === 'setup' ? 'ตั้งค่าระบบ' : area === 'login' ? 'เข้าสู่ระบบ'
    : view === 'create' ? 'เพิ่ม' + noun : view === 'edit' ? 'แก้ไข' + noun : page?.[1] ?? 'หลังบ้าน';
  return { area, part, view, page, authPage, unknown, title };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [{ title }, { config }] = await Promise.all([resolve(props), siteData()]);
  return { title: { absolute: title + ' | ' + config.name }, robots: 'noindex, nofollow' };
}

export default async function AdminPage(props: Props) {
  const { area, part, view, page, authPage, unknown, title } = await resolve(props);
  const { db, bindings } = runtime();
  const [account, { config }] = await Promise.all([currentAccount(), siteData()]);
  if (!area) redirect(account ? '/admin/dashboard' : '/admin/login');
  if (!authPage && !account) redirect('/admin/login');
  if (authPage && account) redirect('/admin/dashboard');
  if (unknown) notFound();
  const logo = config.logoMediaId ? '/images/' + config.logoMediaId : siteConfig.assets.logo;
  const brand = (href: string, subtitle: string) => <a href={href} className="wordmark"><img src={logo} alt="" className="logo" width="48" height="48" /><span>{config.name}<small>{subtitle}</small></span></a>;

  if (authPage || !account) {
    const canSetup = !!bindings.BOOTSTRAP_TOKEN && (await db.select({ id: users.id }).from(users).limit(1)).length === 0;
    if (area === 'setup' && !canSetup) notFound();
    return <>
      <a className="skip" href="#main">ข้ามไปยังเนื้อหา</a>
      <main id="main" className="auth-shell"><div>
        {brand('/', config.tagline)}
        <div className="panel auth-card"><Login setup={area === 'setup'} />{canSetup && area === 'login' && <a className="text-link" href="/admin/setup">ตั้งค่าบัญชีผู้ดูแลคนแรก</a>}</div>
        <a className="text-link" href="/">กลับหน้าเว็บไซต์ <ArrowRight size={15} aria-hidden="true" /></a>
      </div></main>
    </>;
  }

  const restricted = !!page && !canAccess(account.role, page[2]);
  const menu = adminPages.filter(([, , minimum]) => canAccess(account.role, minimum))
    .map(([path, label]) => <a key={path} href={'/admin/' + path} aria-current={path === area ? 'page' : undefined}>{label}</a>);
  const heading = restricted ? 'คุณไม่มีสิทธิ์เข้าถึง' : title;
  return <>
    <a className="skip" href="#main">ข้ามไปยังเนื้อหา</a>
    <div className="admin-shell">
      <aside className="admin-sidebar">
        {brand('/admin/dashboard', 'จัดการเว็บไซต์')}
        <details className="admin-mobile-menu"><summary>เมนูจัดการ</summary><nav aria-label="เมนูหลังบ้านบนมือถือ">{menu}</nav></details>
        <nav className="admin-desktop-menu" aria-label="เมนูหลังบ้าน">{menu}</nav>
      </aside>
      <div className="admin-workspace">
        <header className="admin-header"><a href="/" className="text-link">หน้าเว็บไซต์ <ArrowRight size={14} aria-hidden="true" /></a><span>{account.name}</span><Logout /></header>
        <main className="admin-main stack" id="main">
          <nav className="crumb" aria-label="เส้นทางหลังบ้าน"><a href="/admin/dashboard">หลังบ้าน</a>{view && <><span>/</span><a href="/admin/products">{siteConfig.labels.products}</a></>}<span>/</span><span aria-current="page">{heading}</span></nav><h1>{heading}</h1>
          {restricted ? <a href="/admin/dashboard" className="text-link">กลับหน้าภาพรวม</a>
            : <App key={area + (part ?? '')} area={area} view={view} id={view === 'edit' ? part : undefined} userId={account.id} canManage={canAccess(account.role, 'ADMIN')} superAdmin={account.role === 'SUPER_ADMIN'} />}
        </main>
      </div>
    </div>
  </>;
}
