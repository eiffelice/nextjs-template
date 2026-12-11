import { sitemap } from '@/server/discovery';
import { publicRequest } from '@/server/request';
import { runtime } from '@/server/runtime';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => sitemap(runtime().db, new URL(publicRequest(request).url), false);
