import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: ['127.0.0.1'],
  // Render <title> and meta tags inside <head> for every visitor, not only for known crawlers.
  htmlLimitedBots: /.*/,
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;

// Gives `next dev` the local D1 / R2 bindings and .dev.vars from Wrangler.
initOpenNextCloudflareForDev();
