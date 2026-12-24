export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** The one address of the app, from `hisab.config.json`. Empty on your own computer. */
  ADDRESS?: string;
  /** Secrets, set by the owner with `npm run setup`. Without a password nobody gets in. */
  PASSWORD?: string;
  VAPID_PUBLIC?: string;
  VAPID_PRIVATE?: string;
  /** Only on your own computer, from `scripts/dev.ts` and the tests. */
  DEV?: string;
}
