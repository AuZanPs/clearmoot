/**
 * A fixed-window counter in D1. One upsert per check, atomic in SQLite, so
 * concurrent requests from one IP cannot slip past the limit together. Good
 * enough for abuse on public forms; put a Cloudflare rate-limiting rule in
 * front for volumetric attacks.
 */
import { sql } from 'drizzle-orm';
import type { Context } from 'hono';
import type { Db } from '../db';
import type { AppContext } from '../types';
import { HttpError } from './core';

export async function hit(db: Db, key: string, limit: number, windowMs: number, now = Date.now()) {
  const start = now - (now % windowMs);
  const rows = await db.all<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count) values (${key}, ${start}, 1)
    on conflict(key) do update set
      count = case when rate_limits.window_start < ${start} then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < ${start} then ${start} else rate_limits.window_start end
    returning count`);
  return (rows[0]?.count ?? 1) <= limit;
}

export function clientIp(c: Context<AppContext>): string {
  return (
    c.req.header('cf-connecting-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    'local'
  );
}

const MIN = 60 * 1000;

/** Throw 429 when any of the given buckets is over its limit. */
export async function limit(
  c: Context<AppContext>,
  buckets: { name: string; id: string; max: number; windowMin: number }[],
) {
  const db = c.get('db');
  for (const b of buckets) {
    const ok = await hit(db, `${b.name}:${b.id}`, b.max, b.windowMin * MIN);
    if (!ok) {
      throw new HttpError(429, 'rate_limited', 'Too many attempts. Wait a moment and try again.');
    }
  }
}
