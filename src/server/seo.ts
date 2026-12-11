import type { SiteSettings } from '../lib/site';

/** A business with an address is described as a LocalBusiness, otherwise as an Organization. */
export function organization(config: SiteSettings) {
  const sameAs = [config.businessProfileUrl, config.facebookUrl].filter(Boolean);
  if (!config.address) return { '@type': 'Organization', name: config.name, url: config.siteUrl || undefined, telephone: config.phone || undefined, sameAs };
  return {
    '@type': 'LocalBusiness', name: config.name,
    url: config.siteUrl || undefined, telephone: config.phone || undefined,
    hasMap: config.mapsUrl || undefined, sameAs,
    address: { '@type': 'PostalAddress', streetAddress: config.address },
    geo: config.latitude && config.longitude ? { '@type': 'GeoCoordinates', latitude: Number(config.latitude), longitude: Number(config.longitude) } : undefined,
  };
}
export function breadcrumbs(origin: string, ...items: [string, string][]) {
  return { '@type': 'BreadcrumbList', itemListElement: [['หน้าหลัก', '/'], ...items].map(([name, url], i) =>
    ({ '@type': 'ListItem', position: i + 1, name, item: new URL(url, origin).href })) };
}
