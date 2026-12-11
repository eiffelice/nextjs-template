import { getCloudflareContext } from '@opennextjs/cloudflare';
import { database, type Bindings } from './db';

/** Cloudflare bindings of the current request. Only call this while handling a request. */
export function runtime() {
  const { env, ctx } = getCloudflareContext();
  const bindings = env as unknown as Bindings;
  return { bindings, db: database(bindings.DB), defer: (task: Promise<unknown>) => ctx.waitUntil(task) };
}
