import type { Env } from '../server/env.ts';
import { handle } from '../server/index.ts';

/** Cloudflare Pages sends every request here. */
export const onRequest: PagesFunction<Env> = ({ request, env }) => handle(request, env);
