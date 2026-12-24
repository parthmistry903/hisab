import type { Env } from '../server/env.ts';
import { onTimer } from '../server/remind.ts';

/** Has no address. Only the timer of Cloudflare can start it. */
export default {
  scheduled: async (_, env, ctx): Promise<void> => {
    ctx.waitUntil(onTimer(env, Date.now()));
  },
} satisfies ExportedHandler<Env>;
