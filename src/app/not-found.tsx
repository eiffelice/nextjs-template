import type { Metadata } from 'next';
import { SiteShell } from '@/components/site/SiteShell';
import { siteConfig } from '@/config/site';
import { siteData } from '@/server/page-data';

export const metadata: Metadata = { title: 'ไม่พบหน้านี้', robots: 'noindex, follow' };

export default async function NotFound() {
  const { config, availability } = await siteData();
  return <SiteShell config={config} availability={availability}>
    <section className="container section"><h1>ไม่พบหน้านี้</h1><p className="intro">หน้านี้อาจถูกย้ายหรือยังไม่ได้เผยแพร่</p>
      <div className="actions"><a className="button" href="/">กลับหน้าหลัก</a>
        <a className="button outline" href={availability.products ? '/search' : '/contact'}>{availability.products ? 'ค้นหา' + siteConfig.labels.products : 'ติดต่อเรา'}</a></div>
    </section>
  </SiteShell>;
}
