import { getSettings } from '@/server/content';
import { runtime } from '@/server/runtime';

export const dynamic = 'force-dynamic';
export async function GET() {
  const { siteUrl, siteNoindex } = await getSettings(runtime().db);
  const content = siteUrl ? 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n' : 'User-agent: *\nDisallow: /\n';
  const locations = siteUrl && siteNoindex !== 'on'
    ? ['/sitemap.xml', '/image-sitemap.xml'].map((path) => 'Sitemap: ' + new URL(path, siteUrl).href + '\n').join('')
    : '';
  return new Response(content + locations, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
