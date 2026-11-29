/**
 * Better Auth, built per request (Workers keep no state between requests).
 * Email and password only for the MVP; verification turns on once a mail
 * provider is wired (see README).
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { Db } from '../db';
import { schema } from '../db';

export type AuthEnv = { BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string };

export function createAuth(db: Db, env: AuthEnv) {
  const secure = env.BETTER_AUTH_URL.startsWith('https://');
  if (secure && (env.BETTER_AUTH_SECRET ?? '').length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters on an https deployment.');
  }
  const local = env.BETTER_AUTH_URL.startsWith('http://localhost');
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
      },
    }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    basePath: '/api/auth',
    trustedOrigins: [env.BETTER_AUTH_URL, ...(local ? ['http://localhost:8787'] : [])],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    advanced: { useSecureCookies: secure },
  });
}
