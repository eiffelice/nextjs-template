import { ArrowRight, ArrowUpRight, MapPin, Menu, MessageCircle, Phone, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { areaEnabled } from '@/config/modules';
import { siteConfig } from '@/config/site';
import { mapLink, parseMenu, tel, type SiteSettings } from '@/lib/site';
import type { SiteAvailability } from '@/server/content';

type Props = { config: SiteSettings; availability: SiteAvailability; path?: string; children: ReactNode };

export function SiteShell({ config, availability, path = '', children }: Props) {
  const { labels } = siteConfig;
  const logo = config.logoMediaId ? '/images/' + config.logoMediaId : siteConfig.assets.logo;
  const map = mapLink(config);
  const defaultNavigation: [string, string][] = [['/', 'หน้าหลัก'], ['/products', labels.products], ['/services', labels.services],
    ['/promotions', labels.promotions], ['/blog', labels.articles], ['/brands', labels.brands], ['/about', 'เกี่ยวกับเรา']];
  const hasContent: Record<string, boolean> = { products: availability.products, category: availability.products, search: availability.products,
    promotions: availability.promotions, brands: availability.brands, blog: availability.articles };
  // Hide links to switched-off modules and to sections that have nothing published yet.
  const visible = ([url]: [string, string]) => {
    const root = url.split('/')[1];
    return areaEnabled(root) && (!Object.hasOwn(hasContent, root) || hasContent[root]);
  };
  const navigation = (config.navigationLinks ? parseMenu(config.navigationLinks) : defaultNavigation).filter(visible);
  const footerLinks = config.footerLinks ? parseMenu(config.footerLinks).filter(visible) : navigation.filter(([url]) => url !== '/');
  const mobileNavigation: [string, string][] = navigation.some(([url]) => url === '/contact') ? navigation : [...navigation, ['/contact', 'ติดต่อเรา']];
  const current = (url: string) => (url === '/' ? path === '/' : path.startsWith(url)) ? 'page' as const : undefined;
  const wordmark = (lazy: boolean) => <a className="wordmark" href="/">
    <img src={logo} alt="" className="logo" width="48" height="48" loading={lazy ? 'lazy' : undefined} />
    <span>{config.name}<small>{config.tagline}</small></span>
  </a>;
  const hasQuickContact = !!(config.phone || config.lineUrl || map);
  return <>
    <a className="skip" href="#main">ข้ามไปยังเนื้อหา</a>
    {(config.address || config.phone) && <div className="utility"><div className="container utility-inner">
      {config.address ? <a href={map}><MapPin size={14} aria-hidden="true" /> {config.address}</a> : <span />}
      {config.phone && <a className="utility-phone" href={tel(config.phone)}><Phone size={14} aria-hidden="true" /> {config.phone}</a>}
    </div></div>}
    <header className="header">
      <div className="container navigation">
        {wordmark(false)}
        <nav aria-label="เมนูหลัก" className="desktop-nav">{navigation.map(([url, label]) => <a key={url} href={url} aria-current={current(url)}>{label}</a>)}</nav>
        <div className="header-actions">
          {availability.products && <a className="icon-button" href="/search" aria-label={'ค้นหา' + labels.products}><Search size={21} aria-hidden="true" /></a>}
          <a className="button header-contact" href="/contact">ติดต่อเรา <ArrowRight size={15} aria-hidden="true" /></a>
          <details className="mobile-nav"><summary className="icon-button" aria-label="เปิดเมนู"><Menu size={23} aria-hidden="true" /></summary>
            <nav aria-label="เมนูบนมือถือ">{mobileNavigation.map(([url, label]) => <a key={url} href={url} aria-current={current(url)}>{label}</a>)}</nav>
          </details>
        </div>
      </div>
    </header>
    <main id="main">{children}</main>
    <footer className="footer">
      <div className="container foot-grid">
        <div>{wordmark(true)}{config.address && <p>{config.address}</p>}{config.hours && <p>{config.hours}</p>}{config.footerText && <p>{config.footerText}</p>}</div>
        <div><h2>สำรวจเว็บไซต์</h2>{footerLinks.map(([url, label]) => <a key={url} href={url}>{label}</a>)}</div>
        <div><h2>ติดต่อเรา</h2>
          {config.phone && <a href={tel(config.phone)}>{config.phone}</a>}
          {config.lineUrl && <a href={config.lineUrl}>LINE <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {config.businessProfileUrl && <a href={config.businessProfileUrl}>Google Business Profile <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {config.facebookUrl && <a href={config.facebookUrl}>Facebook <ArrowUpRight size={14} aria-hidden="true" /></a>}
          <a href="/contact">ช่องทางติดต่อ</a>
        </div>
      </div>
      <div className="container foot-bottom"><span>© {new Date().getFullYear()} {config.name}</span><div><a href="/privacy">ความเป็นส่วนตัว</a><a href="/terms">ข้อกำหนด</a></div></div>
    </footer>
    {hasQuickContact && <nav className="mobile-contact" aria-label="ติดต่อแบบด่วน">
      {config.phone && <a href={tel(config.phone)}><Phone size={18} aria-hidden="true" /> โทร</a>}
      {config.lineUrl && <a href={config.lineUrl}><MessageCircle size={18} aria-hidden="true" /> LINE</a>}
      {map && <a href={map}><MapPin size={18} aria-hidden="true" /> แผนที่</a>}
    </nav>}
    {config.siteUrl && config.webAnalyticsToken && <script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: config.webAnalyticsToken })} />}
  </>;
}
