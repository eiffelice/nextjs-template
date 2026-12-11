import { useState, type SubmitEvent } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { sectionEnabled } from '../config/modules';
import { siteConfig } from '../config/site';
import { homeSections, type SiteSettings } from '../lib/site';
import { request, useLoad, field, message, post } from './client';
import { Loading, Status, Submit, type Media } from './common';

const fields: Record<keyof SiteSettings, string> = {
  name: 'ชื่อเว็บไซต์หรือธุรกิจ', tagline: 'สโลแกนหรือชื่อรอง', address: 'ที่อยู่', phone: 'เบอร์โทรศัพท์', alternatePhone: 'เบอร์โทรศัพท์สำรอง', email: 'อีเมล',
  facebookUrl: 'URL ของ Facebook', messengerUrl: 'URL ของ Messenger', lineUrl: 'URL ของ LINE ที่ยืนยันแล้ว',
  mapsUrl: 'ลิงก์ Google Maps', embedUrl: 'URL จาก Google Maps Embed', hours: 'เวลาเปิดทำการ',
  latitude: 'ละติจูดที่ยืนยันแล้ว', longitude: 'ลองจิจูดที่ยืนยันแล้ว', siteUrl: 'โดเมนหลัก (HTTPS)',
  googleVerification: 'รหัสยืนยัน Google Search Console', businessProfileUrl: 'ลิงก์ Google Business Profile',
  siteNoindex: 'การจัดทำดัชนีทั้งเว็บไซต์', maintenance: 'โหมดปิดปรับปรุงเว็บไซต์', socialMediaId: 'รูปแชร์เริ่มต้น',
  navigationLinks: 'ลิงก์เมนูหลัก', footerLinks: 'ลิงก์ท้ายเว็บไซต์', footerText: 'ข้อความท้ายเว็บไซต์',
  webAnalyticsToken: 'Cloudflare Web Analytics Token', logoMediaId: 'โลโก้', homeTitle: 'หัวข้อหลัก',
  homeDescription: 'ข้อความใต้หัวข้อ', homeOrder: 'ลำดับส่วนหน้าแรก', seoTitle: 'ชื่อเว็บไซต์สำหรับ SEO', seoDescription: 'คำอธิบายเว็บไซต์สำหรับ SEO',
};
const areas: Record<string, Array<keyof SiteSettings>> = {
  homepage: ['homeTitle', 'homeDescription', 'homeOrder'],
  seo: ['seoTitle', 'seoDescription', 'siteUrl', 'webAnalyticsToken', 'googleVerification', 'businessProfileUrl', 'siteNoindex', 'socialMediaId'],
  navigation: ['navigationLinks'],
  footer: ['footerLinks', 'footerText'],
  settings: ['name', 'tagline', 'address', 'phone', 'alternatePhone', 'email', 'hours', 'logoMediaId', 'facebookUrl', 'messengerUrl', 'lineUrl', 'mapsUrl', 'embedUrl', 'latitude', 'longitude', 'maintenance'],
};
const { labels } = siteConfig;
const sections: Record<string, string> = { categories: labels.categories, featured: labels.products + 'แนะนำ', new: labels.products + 'ใหม่', promotions: labels.promotions, brands: labels.brands, services: labels.services, reviews: labels.reviews, articles: labels.articles, location: 'ที่ตั้งและการติดต่อ' };

export function Settings({ area, superAdmin }: { area: string; superAdmin: boolean }) {
  const state = useLoad<SiteSettings>('/admin/settings');
  if (state.error) return <Status error={state.error} />;
  if (!state.data) return <Loading />;
  const keys = areas[area].filter((key) => superAdmin || !['siteUrl', 'webAnalyticsToken', 'googleVerification'].includes(key));
  return <SettingsForm keys={keys} config={state.data} area={area} />;
}

function SettingsForm({ keys, config, area }: { keys: Array<keyof SiteSettings>; config: SiteSettings; area: string }) {
  const [order, setOrder] = useState(config.homeOrder.split(',').filter((section) => section && sectionEnabled(section)));
  const [title, setTitle] = useState(config.homeTitle);
  const [description, setDescription] = useState(config.homeDescription);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const media = useLoad<Media[]>(['settings', 'seo'].includes(area) ? '/admin/media' : null);
  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = Object.fromEntries(keys.map((key) => [key, key === 'homeOrder' ? order.join(',') : field(data, key)]));
    setBusy(true); setSuccess(''); setError('');
    try { await request('/admin/settings', post(input, 'PUT')); setSuccess('บันทึกการตั้งค่าแล้ว'); }
    catch (failure) { setError(message(failure)); } finally { setBusy(false); }
  }
  function move(index: number, direction: number) {
    const next = [...order];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setOrder(next);
  }
  return <form className="panel stack" onSubmit={save}>
    <Status error={error || media.error} success={success} />
    {keys.map((key) => {
      if (key === 'homeOrder') return <fieldset className="stack" key={key}><legend>{fields[key]}</legend>
        <ol className="section-order">{order.map((section, index) => <li key={section}><span>{sections[section]}</span>
          <button type="button" className="icon-button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={'เลื่อน ' + sections[section] + ' ขึ้น'}><ArrowUp size={17} /></button>
          <button type="button" className="icon-button" disabled={index === order.length - 1} onClick={() => move(index, 1)} aria-label={'เลื่อน ' + sections[section] + ' ลง'}><ArrowDown size={17} /></button>
          <button type="button" className="button outline" onClick={() => setOrder(order.filter((item) => item !== section))}>ซ่อน</button></li>)}</ol>
        {homeSections.filter((section) => sectionEnabled(section) && !order.includes(section)).map((section) => <button key={section} type="button" className="button outline" onClick={() => setOrder([...order, section])}>แสดง {sections[section]}</button>)}
      </fieldset>;
      if (key === 'navigationLinks' || key === 'footerLinks') return <label className="form-label" key={key}>{fields[key]}
        <textarea name={key} maxLength={1500} rows={8} defaultValue={config[key]} placeholder={'หน้าหลัก | /\nติดต่อเรา | /contact'} />
        <small>ชื่อเมนู | /เส้นทาง หนึ่งลิงก์ต่อบรรทัด เรียงตามลำดับที่ต้องการ เว้นว่างเพื่อใช้เมนูเดิม</small>
      </label>;
      if (key === 'siteNoindex' || key === 'maintenance') return <label className="form-label" key={key}>{fields[key]}
        <select name={key} defaultValue={config[key]}><option value="off">{key === 'siteNoindex' ? 'อนุญาต' : 'การทำงานปกติ'}</option>
          <option value="on">{key === 'siteNoindex' ? 'ขอไม่ให้จัดทำดัชนี' : 'ปิดปรับปรุง'}</option></select></label>;
      if (key === 'logoMediaId' || key === 'socialMediaId') return <label className="form-label" key={key}>{fields[key]}
        <select name={key} defaultValue={config[key]} key={media.data ? 'loaded' : 'initial'}><option value="">ใช้รูปเริ่มต้น</option>
          {config[key] && !media.data?.some((item) => item.id === config[key]) && <option value={config[key]}>รูปปัจจุบัน</option>}
          {media.data?.map((item) => <option key={item.id} value={item.id}>{item.alt}</option>)}</select></label>;
      if (key === 'homeTitle' || key === 'homeDescription') return <label className="form-label" key={key}>{fields[key]}
        <textarea rows={2} name={key} maxLength={1500} value={key === 'homeTitle' ? title : description} onChange={(event) => (key === 'homeTitle' ? setTitle : setDescription)(event.target.value)} />
      </label>;
      return <label className="form-label" key={key}>{fields[key]}
        <input name={key} maxLength={1500} defaultValue={config[key]} type={key === 'email' ? 'email' : key.toLowerCase().endsWith('url') ? 'url' : 'text'} />
      </label>;
    })}
    {area === 'settings' && <p>ใช้ URL จากเมนูแชร์และฝังแผนที่ของ Google Maps หากเว้นว่าง เว็บไซต์จะแสดงลิงก์เปิดแผนที่</p>}
    {area === 'homepage' && preview && <div className="panel prose" aria-label="ตัวอย่างหน้าแรก"><h2>{title}</h2><p>{description}</p><ol>{order.map((section) => <li key={section}>{sections[section]}</li>)}</ol></div>}
    <div className="admin-tools"><Submit busy={busy}>บันทึกการตั้งค่า</Submit>
      {area === 'homepage' && <button type="button" className="button outline" onClick={() => setPreview(!preview)}>{preview ? 'ปิดตัวอย่าง' : 'ดูตัวอย่างหน้าแรก'}</button>}</div>
  </form>;
}
