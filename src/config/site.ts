/**
 * Start here when you build a new website from this template.
 * Colours live in src/styles/theme.css. Everything an owner edits at runtime
 * (name, phone, menus, homepage text...) is managed in /admin and stored in the database;
 * `defaults` below is only what a brand-new database shows.
 */
export const siteConfig = {
  lang: 'th',
  locale: 'th-TH',
  ogLocale: 'th_TH',
  timeZone: 'Asia/Bangkok',
  /** Offset of `timeZone`, used by the promotion date fields in the admin. */
  utcOffset: '+07:00',
  /** Prices are stored as integers in 1/100 of this currency. */
  currency: 'THB',
  /** Cookie name for admin sessions. Must keep the __Host- prefix. */
  sessionCookie: '__Host-site-session',
  themeColor: '#1f2a44',
  assets: { logo: '/logo.svg', icon: '/icon.svg', hero: '/hero.svg' },
  /** Switch off the parts a website does not need. They disappear from the menu, pages and admin. */
  modules: {
    products: true,
    brands: true,
    promotions: true,
    articles: true,
    services: true,
    reviews: true,
  },
  /** Rename the modules, for example products -> "ผลงาน" or "คอร์สเรียน". */
  labels: {
    products: 'สินค้า',
    categories: 'หมวดหมู่',
    brands: 'แบรนด์',
    promotions: 'โปรโมชั่น',
    articles: 'บทความ',
    services: 'บริการ',
    reviews: 'รีวิว',
  },
  /** Short selling points under the homepage hero. Use an empty list to hide the strip. */
  highlights: [
    { title: 'จุดเด่นข้อที่หนึ่ง', text: 'อธิบายสั้น ๆ ว่าทำไมลูกค้าควรเลือกคุณ' },
    { title: 'จุดเด่นข้อที่สอง', text: 'แก้ข้อความนี้ใน src/config/site.ts' },
    { title: 'จุดเด่นข้อที่สาม', text: 'หรือลบออกเพื่อซ่อนแถบนี้' },
  ] as { title: string; text: string }[],
  defaults: {
    name: 'ชื่อเว็บไซต์',
    tagline: '',
    seoTitle: '',
    seoDescription: '',
    homeTitle: 'หัวข้อหลักของเว็บไซต์',
    homeDescription: 'ข้อความแนะนำเว็บไซต์ของคุณ แก้ไขได้จากหลังบ้านที่เมนูหน้าแรก',
    about: 'เล่าเรื่องราวของคุณที่นี่ สร้างหน้าที่ใช้ slug ว่า about ในหลังบ้านเพื่อแทนข้อความนี้',
    privacy: 'ใส่นโยบายความเป็นส่วนตัวของคุณที่นี่ โดยสร้างหน้าที่ใช้ slug ว่า privacy ในหลังบ้าน ควรให้ผู้เชี่ยวชาญตรวจก่อนเปิดใช้งานจริง',
    terms: 'ใส่ข้อกำหนดการใช้งานของคุณที่นี่ โดยสร้างหน้าที่ใช้ slug ว่า terms ในหลังบ้าน',
  },
};
export type ModuleName = keyof typeof siteConfig.modules;
