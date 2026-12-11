import { ArrowRight, ArrowUpRight, Clock, MessageCircle, Navigation, Phone } from 'lucide-react';
import { mapLink, tel, type SiteSettings } from '@/lib/site';
import { MapPanel } from './MapPanel';

export function Location({ config, contact = false }: { config: SiteSettings; contact?: boolean }) {
  const destination = config.latitude && config.longitude ? config.latitude + ',' + config.longitude
    : config.address ? config.name + ' ' + config.address : '';
  const map = mapLink(config);
  const hasChannel = !!(config.phone || config.lineUrl || config.facebookUrl || config.email);
  return <section className={'location' + (!contact || !config.embedUrl ? ' location-compact' : '')} aria-labelledby="location-title">
    <div className="location-copy">
      <h2 id="location-title">{contact ? 'ที่ตั้งและการติดต่อ' : 'ติดต่อเรา'}</h2>
      {config.address && <p>{config.address}</p>}
      {config.hours && <p className="location-hours"><Clock size={17} aria-hidden="true" /> <span>{config.hours}</span></p>}
      {contact && !hasChannel && !config.address && <p>ยังไม่ได้ใส่ข้อมูลติดต่อ ผู้ดูแลเพิ่มได้จากเมนูตั้งค่าเว็บไซต์ในหลังบ้าน</p>}
      <div className="actions">
        {!contact && <a className="button" href="/contact">ช่องทางติดต่อ <ArrowRight size={16} aria-hidden="true" /></a>}
        {contact && destination && <a className="button" href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination)}><Navigation size={16} aria-hidden="true" /> นำทาง</a>}
        {map && <a className="button outline" href={map}>เปิดใน Google Maps <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </div>
      {contact && hasChannel && <div className="location-channels">
        {config.phone && <a className="text-link" href={tel(config.phone)}><Phone size={17} aria-hidden="true" /> {config.phone}</a>}
        {config.lineUrl && <a className="text-link" href={config.lineUrl}><MessageCircle size={17} aria-hidden="true" /> LINE</a>}
        {config.facebookUrl && <a className="text-link" href={config.facebookUrl}>Facebook <ArrowUpRight size={15} aria-hidden="true" /></a>}
      </div>}
    </div>
    {contact && config.embedUrl && <MapPanel src={config.embedUrl} title={'แผนที่ ' + config.name} />}
  </section>;
}
