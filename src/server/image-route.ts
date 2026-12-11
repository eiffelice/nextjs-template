import { getSession } from './auth';
import { serveImage } from './media';
import { decodeSegment, publicRequest } from './request';
import { runtime } from './runtime';

export async function imageRoute(request: Request, context: { params: Promise<{ id: string; name?: string }> }) {
  const { id, name } = await context.params;
  if (!/^[\da-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const { db, bindings, defer } = runtime();
  const wantsPreview = new URL(request.url).searchParams.has('preview');
  const preview = wantsPreview && Boolean(await getSession(db, request));
  if (wantsPreview && !preview) return new Response(null, { status: 404 });
  return serveImage(db, bindings.MEDIA, id, preview, publicRequest(request), name && decodeSegment(name), defer);
}
