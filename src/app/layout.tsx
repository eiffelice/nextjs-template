import '@fontsource-variable/inter';
import '@fontsource-variable/noto-sans-thai';
import '../styles/theme.css';
import '../styles/site.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { siteConfig } from '@/config/site';

// Every page reads the database, so nothing is prerendered at build time.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { icons: { icon: siteConfig.assets.icon } };
export const viewport: Viewport = { themeColor: siteConfig.themeColor };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang={siteConfig.lang} data-scroll-behavior="smooth"><body>{children}</body></html>;
}
