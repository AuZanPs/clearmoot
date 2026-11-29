import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export const createDb = (d1: D1Database) => drizzle(d1, { schema });
export type Db = ReturnType<typeof createDb>;
export { schema };

/** SQLite reports unique failures only in the message; Drizzle and D1 wrap it. */
export function isUniqueViolation(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
    const { message } = current as { message?: unknown };
    if (typeof message === 'string' && message.includes('UNIQUE constraint failed')) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
