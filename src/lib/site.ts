import { siteConfig } from '../config/site';

export const siteDefaults = {
  name: siteConfig.defaults.name,
  tagline: siteConfig.defaults.tagline,
  address: '',
  phone: '',
  alternatePhone: '',
  email: '',
  facebookUrl: '',
  messengerUrl: '',
  lineUrl: '',
  mapsUrl: '',
  embedUrl: '',
  hours: '',
  latitude: '',
  longitude: '',
  siteUrl: '',
  webAnalyticsToken: '',
  logoMediaId: '',
  socialMediaId: '',
  googleVerification: '',
  businessProfileUrl: '',
  siteNoindex: 'off',
  maintenance: 'off',
  navigationLinks: '',
  footerLinks: '',
  footerText: '',
  homeTitle: siteConfig.defaults.homeTitle,
  homeDescription: siteConfig.defaults.homeDescription,
  homeOrder: 'categories,featured,new,promotions,brands,services,reviews,articles,location',
  seoTitle: siteConfig.defaults.seoTitle,
  seoDescription: siteConfig.defaults.seoDescription,
};

export const availabilityLabels = { 'on-request': 'สอบถามสถานะ', available: 'พร้อมจำหน่าย', unavailable: 'ไม่พร้อมจำหน่าย' };

export const parseMenu = (value: string) => value.split('\n').filter(Boolean).map((line) => {
  const separator = line.indexOf('|');
  return [line.slice(separator + 1).trim(), line.slice(0, separator).trim()] as [string, string];
});

export const homeSections = ['categories', 'featured', 'new', 'promotions', 'brands', 'services', 'reviews', 'articles', 'location'] as const;
export type SiteSettings = typeof siteDefaults;
export const tel = (phone: string) => 'tel:' + phone.replace(/[^+0-9]/g, '');
/** Empty when the owner has not entered a map link or an address yet. */
export const mapLink = (config: SiteSettings) => config.mapsUrl ||
  (config.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(config.name + ' ' + config.address) : '');
export const price = (minor: number | null) => minor === null ? 'สอบถามราคา'
  : new Intl.NumberFormat(siteConfig.locale, { style: 'currency', currency: siteConfig.currency }).format(minor / 100);
