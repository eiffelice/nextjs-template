import { asc } from 'drizzle-orm';
import { redirects } from '../../database/schema';
import { z } from 'zod';
import { getSettings, settingsShape } from './content';
import type { DB } from './db';
import { redirectInput } from './redirects';
import { audit, HttpError } from './shared';

const prefix = 'backups/settings/';
const suffix = '.json';
const schema = z.object({ version: z.literal(1), createdAt: z.iso.datetime(), config: settingsShape,
  redirects: z.array(redirectInput).max(1000) });
const path = (id: string) => prefix + z.uuid().parse(id) + suffix;

export async function listBackups(bucket: R2Bucket, cursor?: string) {
  const list = await bucket.list({ prefix, limit: 30, cursor });
  return { items: list.objects.map((item) => ({ id: item.key.slice(prefix.length, -suffix.length), size: item.size, createdAt: item.uploaded.toISOString() })),
    cursor: list.truncated ? list.cursor : undefined };
}

export async function snapshotSettings(db: DB, bucket: R2Bucket, userId: string) {
  const id = crypto.randomUUID();
  const key = path(id);
  const [config, rows] = await Promise.all([getSettings(db), db.select().from(redirects).orderBy(asc(redirects.source)).limit(1001)]);
  if (rows.length > 1000) throw new HttpError(409, 'จำนวน Redirect เกินขีดจำกัดของไฟล์สำรองจากหลังบ้าน');
  const payload = schema.parse({ version: 1, createdAt: new Date().toISOString(), config, redirects: rows });
  await bucket.put(key, JSON.stringify(payload), { httpMetadata: { contentType: 'application/json' } });
  try { await audit(db, userId, 'snapshot', 'backup', id); }
  catch (error) { await bucket.delete(key); throw error; }
  return { id };
}

export async function restoreSettings(db: DB, bucket: R2Bucket, id: string, commit: boolean, userId: string) {
  const file = await bucket.get(path(id));
  if (!file || file.size > 2 * 1024 * 1024) throw new HttpError(404, 'ไม่พบชุดสำรองการตั้งค่า');
  const snapshot = schema.parse(await file.json());
  const summary = { createdAt: snapshot.createdAt, settings: Object.keys(snapshot.config).length, redirects: snapshot.redirects.length, restored: commit };
  if (!commit) return summary;

  const client = db.$client;
  const auditEntry = audit(db, userId, 'restore', 'backup', id).toSQL();
  await client.batch([
    client.prepare(`insert into settings ("key", value, updatedAt)
      select "key", json_quote(value), ? from json_each(?) where true
      on conflict("key") do update set value = excluded.value, updatedAt = excluded.updatedAt`)
      .bind(new Date().toISOString(), JSON.stringify(snapshot.config)),
    client.prepare('delete from redirects'),
    client.prepare(`insert into redirects ("source", target)
      select json_extract(value, '$.source'), json_extract(value, '$.target') from json_each(?)`).bind(JSON.stringify(snapshot.redirects)),
    client.prepare(auditEntry.sql).bind(...auditEntry.params),
  ]);
  return summary;
}
