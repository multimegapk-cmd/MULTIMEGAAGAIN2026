import type { EnvMap } from '../backend/env.ts';
import { handlePortableRequest } from '../backend/router.ts';
import type { CloudflareR2BucketLike } from '../backend/storage/r2BindingAdapter.ts';

interface CloudflareWorkerEnv extends Record<string, unknown> {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  MEDIA_BUCKET?: CloudflareR2BucketLike;
  HYPERDRIVE?: { connectionString: string };
}

interface CloudflareExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

function extractStringEnv(env: CloudflareWorkerEnv): EnvMap {
  const out: EnvMap = {};
  for (const [k, v] of Object.entries(env)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  if (env.HYPERDRIVE?.connectionString) {
    out.HYPERDRIVE_URL = env.HYPERDRIVE.connectionString;
  }
  return out;
}

export default {
  async fetch(
    request: Request,
    env: CloudflareWorkerEnv,
    ctx: CloudflareExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname === '/api' ||
      url.pathname.startsWith('/media/')
    ) {
      return handlePortableRequest(request, {
        clientIp: request.headers.get('cf-connecting-ip') || 'unknown',
        env: extractStringEnv(env),
        perRequestDb: true,
        r2Bucket: env.MEDIA_BUCKET,
        onCleanup: (cleanupPromise) => ctx.waitUntil(cleanupPromise),
      });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) not configured.', { status: 404 });
  },
};
