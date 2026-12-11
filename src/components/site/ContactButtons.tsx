import { ArrowRight, MessageCircle, Phone } from 'lucide-react';
import { tel, type SiteSettings } from '@/lib/site';

/** The contact channels the owner has filled in, with the contact page as the fallback. */
export function ContactButtons({ config }: { config: SiteSettings }) {
  return <>
    {config.phone && <a className="button" href={tel(config.phone)}><Phone size={17} aria-hidden="true" /> โทรสอบถาม</a>}
    {config.messengerUrl && <a className="button outline" href={config.messengerUrl}><MessageCircle size={17} aria-hidden="true" /> Messenger</a>}
    {config.lineUrl && <a className="button outline" href={config.lineUrl}>LINE</a>}
    <a className={config.phone ? 'button outline' : 'button'} href="/contact">ช่องทางติดต่อ <ArrowRight size={16} aria-hidden="true" /></a>
  </>;
}
