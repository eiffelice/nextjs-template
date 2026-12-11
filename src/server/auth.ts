import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { Buffer } from 'node:buffer';
import { timingSafeEqual } from 'node:crypto';
import { siteConfig } from '../config/site';
import { rateLimits, sessions, userRoles, users } from '../../database/schema';
import type { DB } from './db';
import { audit, HttpError } from './shared';

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'EDITOR';
const roles = ['SUPER_ADMIN', 'ADMIN', 'EDITOR'] as const;
export const canAccess = (role: Role, minimum: Role) => roles.indexOf(role) <= roles.indexOf(minimum);
export type UserSession = { id: string; name: string; email: string; role: Role; sessionId: string };
const encoder = new TextEncoder();
const version = 'pbkdf2-sha256-hmac-v1';
const dummyHash = [version, '0'.repeat(32), '0'.repeat(64)].join(':');
const duration = 8 * 60 * 60;
const cookie = siteConfig.sessionCookie;

export function matchesSecret(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function derive(password: string, salt: string, pepper: string) {
  if (pepper.length < 32) throw new HttpError(503, 'ยังไม่ได้ตั้งค่าระบบเข้าสู่ระบบ');
  const key = await crypto.subtle.importKey('raw', encoder.encode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const input = await crypto.subtle.sign('HMAC', key, encoder.encode(password));
  const passwordKey = await crypto.subtle.importKey('raw', input, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', iterations: 100_000, salt: Uint8Array.from(Buffer.from(salt, 'hex')) }, passwordKey, 256);
  return Buffer.from(bits).toString('hex');
}

export async function hashPassword(password: string, pepper: string) {
  const salt = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
  return [version, salt, await derive(password, salt, pepper)].join(':');
}

export async function verifyPassword(password: string, stored: string | null, pepper: string) {
  const [format, salt, expected] = stored?.match(/^pbkdf2-sha256-hmac-v1:[a-f0-9]{32}:[a-f0-9]{64}$/)
    ? stored.split(':') : dummyHash.split(':');
  const digest = await derive(password, salt, pepper);
  return !!stored && format === version && matchesSecret(digest, expected);
}

const hashToken = async (token: string) => Buffer.from(await crypto.subtle.digest('SHA-256', encoder.encode(token))).toString('hex');
export function sessionCookie(token: string, maxAge = duration) {
  return cookie + '=' + token + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + maxAge;
}

export async function getSession(db: DB, request: Pick<Request, 'headers'>): Promise<UserSession | null> {
  const token = request.headers.get('cookie')?.split(';').map((item) => item.trim())
    .find((item) => item.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const rows = await db.select({ id: users.id, email: users.email, name: users.name, role: userRoles.role, sessionId: sessions.id })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId)).innerJoin(userRoles, eq(userRoles.userId, users.id))
    .where(and(eq(sessions.id, await hashToken(token)), gt(sessions.expiresAt, Date.now()), eq(users.active, true)));
  return rows.sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role))[0] ?? null;
}

export async function enforceRateLimit(db: DB, key: string, limit: number, minutes: number) {
  const window = Math.floor(Date.now() / (minutes * 60_000));
  const id = await hashToken(minutes + ':' + key);
  const [row] = await db.insert(rateLimits).values({ id, window, count: 1 }).onConflictDoUpdate({
    target: rateLimits.id,
    set: { count: sql`case when ${rateLimits.window} = ${window} then ${rateLimits.count} + 1 else 1 end`, window },
  }).returning({ count: rateLimits.count });
  if (row.count > limit) throw new HttpError(429, 'ลองใหม่ในภายหลัง');
}

export async function login(db: DB, email: string, password: string, pepper: string) {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const valid = await verifyPassword(password, user?.passwordHash ?? null, pepper);
  if (!user?.active || !valid) throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, Date.now())),
    db.insert(sessions).values({ id: await hashToken(token), userId: user.id, expiresAt: Date.now() + duration * 1000 }),
    audit(db, user.id, 'login', 'auth', user.id),
  ]);
  return token;
}

export async function bootstrap(db: DB, user: { name: string; email: string; password: string }, pepper: string) {
  const id = crypto.randomUUID();
  const hash = await hashPassword(user.password, pepper);
  const connection = db.$client;
  const [result] = await connection.batch([
    connection.prepare('INSERT INTO users (id, email, name, passwordHash) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)')
      .bind(id, user.email, user.name, hash),
    connection.prepare("INSERT INTO user_roles (userId, role) SELECT id, 'SUPER_ADMIN' FROM users WHERE id = ?").bind(id),
    connection.prepare("INSERT INTO audit_logs (id, userId, action, resource, resourceId) SELECT ?, id, 'bootstrap', 'users', id FROM users WHERE id = ?")
      .bind(crypto.randomUUID(), id),
  ]);
  if (!result.meta.changes) throw new HttpError(409, 'มีบัญชีผู้ดูแลอยู่แล้ว');
}
