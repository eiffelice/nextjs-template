import { auditLogs } from '../../database/schema';
import type { DB } from './db';

export class HttpError extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503, message: string) { super(message); }
}
export const audit = (db: DB, userId: string, action: string, resource: string, resourceId: string) =>
  db.insert(auditLogs).values({ id: crypto.randomUUID(), userId, action, resource, resourceId });
