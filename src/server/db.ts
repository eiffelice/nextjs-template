import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../../database/schema';

export const database = (binding: D1Database) => drizzle(binding, { schema });
export type DB = ReturnType<typeof database>;
export type Bindings = { DB: D1Database; MEDIA: R2Bucket; BOOTSTRAP_TOKEN?: string; AUTH_PEPPER?: string; MEDIA_MAX_MB?: string };
