import type { Metadata } from 'next';
import { siteConfig } from '../config/site';
import type { SiteSettings } from '../lib/site';

export type PageMeta = {
  path: string; title?: string; description?: string; image?: string; noindex?: boolean;
  canonicalUrl?: string; ogType?: 'website' | 'article';
};

export function pageMetadata(config: SiteSettings, page: PageMeta): Metadata {
  const title = page.title || config.seoTitle || config.name;
  const description = page.description || config.seoDescription || config.homeDescription;
  const canonical = config.siteUrl ? page.canonicalUrl || new URL(page.path, config.siteUrl).href : undefined;
  const share = page.image || (config.socialMediaId ? '/images/' + config.socialMediaId : undefined);
  const image = config.siteUrl && share ? new URL(share, config.siteUrl).href : undefined;
  const hidden = page.noindex || config.siteNoindex === 'on' || !config.siteUrl;
  return {
    title: { absolute: title }, description,
    robots: hidden ? 'noindex, follow' : 'index, follow',
    alternates: canonical ? { canonical } : undefined,
    verification: config.googleVerification ? { google: config.googleVerification } : undefined,
    openGraph: { type: page.ogType ?? 'website', locale: siteConfig.ogLocale, title, description, url: canonical, images: image ? [image] : undefined },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image ? [image] : undefined },
  };
}
