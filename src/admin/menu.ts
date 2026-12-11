import { areaEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import type { Role } from '../server/auth';

const { labels } = siteConfig;
const all: Array<[area: string, title: string, minimum: Role]> = [
  ['dashboard', 'ภาพรวม', 'EDITOR'], ['products', labels.products, 'ADMIN'], ['categories', labels.categories, 'ADMIN'],
  ['brands', labels.brands, 'ADMIN'], ['promotions', labels.promotions, 'ADMIN'], ['articles', labels.articles, 'EDITOR'],
  ['article-categories', 'หมวดหมู่' + labels.articles, 'EDITOR'], ['media', 'คลังรูปภาพ', 'EDITOR'],
  ['homepage', 'หน้าแรก', 'ADMIN'], ['banners', 'แบนเนอร์', 'ADMIN'], ['navigation', 'เมนูเว็บไซต์', 'ADMIN'],
  ['footer', 'ท้ายเว็บไซต์', 'ADMIN'], ['services', labels.services, 'ADMIN'], ['reviews', labels.reviews, 'ADMIN'],
  ['pages', 'หน้าเว็บไซต์', 'ADMIN'], ['seo', 'SEO', 'ADMIN'], ['redirects', 'เปลี่ยนเส้นทางถาวร', 'ADMIN'],
  ['settings', 'ตั้งค่าเว็บไซต์', 'ADMIN'], ['users', 'บัญชีผู้ใช้', 'SUPER_ADMIN'], ['audit-logs', 'ประวัติการทำรายการ', 'SUPER_ADMIN'],
  ['backup', 'ส่งออกและสำรอง', 'SUPER_ADMIN'], ['account', 'รหัสผ่านของฉัน', 'EDITOR'],
];
export const adminPages = all.filter(([area]) => areaEnabled(area));
