import type { createAuth } from './lib/auth';
import type { Db } from './db';

/** Bindings from wrangler.toml plus the secrets from .dev.vars or `wrangler secret`. */
export type Bindings = Env & {
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  /** Encrypts each community's Midtrans server key at rest. */
  DATA_KEY: string;
  /** Clearmoot's own Midtrans account (organizer subscriptions only). Optional. */
  MIDTRANS_SERVER_KEY?: string;
  MIDTRANS_IS_PRODUCTION?: string;
};

type Auth = ReturnType<typeof createAuth>;

export type AppContext = {
  Bindings: Bindings;
  Variables: {
    db: Db;
    auth: Auth;
    user: Auth['$Infer']['Session']['user'];
    session: Auth['$Infer']['Session']['session'];
  };
};
