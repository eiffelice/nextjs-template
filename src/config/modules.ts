import { siteConfig, type ModuleName } from './site';

/** Public path roots, admin areas and content kinds that belong to an optional module. */
const owners: Record<string, ModuleName> = {
  products: 'products', search: 'products', category: 'products', categories: 'products',
  brands: 'brands', promotions: 'promotions', services: 'services', reviews: 'reviews',
  blog: 'articles', articles: 'articles', 'article-categories': 'articles',
};

export function moduleEnabled(name: ModuleName) {
  // Brands only describe products, so they follow the product module.
  return siteConfig.modules[name] && (name !== 'brands' || siteConfig.modules.products);
}

export const areaEnabled = (area: string) => !Object.hasOwn(owners, area) || moduleEnabled(owners[area]);

export const sectionEnabled = (section: string) => areaEnabled(section === 'featured' || section === 'new' ? 'products' : section);
