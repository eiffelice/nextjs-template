/**
 * The Next.js server may report its own bind address in `request.url`.
 * Rebuild the URL from the Host header so same-origin checks compare what the browser used.
 */
export function publicRequest(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('host');
  if (!host || host === url.host) return request;
  url.port = '';
  url.host = host;
  const protocol = request.headers.get('x-forwarded-proto');
  if (protocol === 'http' || protocol === 'https') url.protocol = protocol;
  return new Request(url, {
    method: request.method, headers: request.headers, body: request.body, signal: request.signal, duplex: 'half',
  } as RequestInit);
}

/** Route and query segments arrive percent-encoded, e.g. Thai slugs. */
export function decodeSegment(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}
