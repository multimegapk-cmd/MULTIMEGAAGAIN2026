import type { DbPoolLike } from '../db.ts';
import { getEnvVar, type EnvMap } from '../env.ts';
import { PostgresMediaStorageAdapter } from './postgresAdapter.ts';
import { CloudflareR2BindingAdapter, type CloudflareR2BucketLike } from './r2BindingAdapter.ts';
import { S3CompatibleStorageAdapter } from './s3Adapter.ts';
import type { MediaStorageAdapter } from './types.ts';

let storageOverride: MediaStorageAdapter | null = null;

export function setStorageAdapterOverride(adapter: MediaStorageAdapter | null): void {
  storageOverride = adapter;
}

export interface StorageCreateOptions {
  provider?: string;
  pool?: DbPoolLike;
  env?: EnvMap;
  r2Bucket?: CloudflareR2BucketLike;
}

export function createStorageAdapter(options: StorageCreateOptions = {}): MediaStorageAdapter {
  if (storageOverride && !options.provider) {
    return storageOverride;
  }

  const env = options.env;
  const provider = (
    options.provider ||
    getEnvVar('STORAGE_PROVIDER', env) ||
    'postgres'
  )
    .trim()
    .toLowerCase();

  // Primary Cloudflare Workers R2 path via native MEDIA_BUCKET binding
  if (provider === 'r2' && options.r2Bucket && !getEnvVar('S3_ACCESS_KEY_ID', env)) {
    return new CloudflareR2BindingAdapter(options.r2Bucket);
  }

  // S3-compatible path (used by CLI `npm run media:migrate` to transfer media into R2, or Backblaze B2/S3)
  if (provider === 'r2' || provider === 's3') {
    const bucket = getEnvVar('S3_BUCKET', env) || '';
    const region = getEnvVar('S3_REGION', env) || (provider === 'r2' ? 'auto' : 'us-east-1');
    const endpoint = getEnvVar('S3_ENDPOINT', env) || undefined;
    const accessKeyId = getEnvVar('S3_ACCESS_KEY_ID', env) || '';
    const secretAccessKey = getEnvVar('S3_SECRET_ACCESS_KEY', env) || '';
    const forcePathStyle = getEnvVar('S3_FORCE_PATH_STYLE', env) === 'true';
    const keyPrefix = getEnvVar('S3_KEY_PREFIX', env) ?? 'media';

    if (!bucket || !accessKeyId || !secretAccessKey) {
      throw new Error(
        provider === 'r2'
          ? 'R2 storage requires either the Cloudflare Worker MEDIA_BUCKET binding (wrangler.toml) or R2 S3 API credentials (S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY).'
          : 'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.',
      );
    }

    return new S3CompatibleStorageAdapter({
      bucket,
      region,
      endpoint,
      accessKeyId,
      secretAccessKey,
      forcePathStyle,
      keyPrefix,
      providerLabel: provider,
    });
  }

  // Optional zero-card database media fallback (if Cloudflare R2 billing verification is unavailable)
  if (provider === 'postgres') {
    if (!options.pool) {
      throw new Error('PostgreSQL database pool is required for STORAGE_PROVIDER=postgres.');
    }
    return new PostgresMediaStorageAdapter(options.pool);
  }

  throw new Error(
    `Unsupported STORAGE_PROVIDER "${provider}". Supported values: r2, s3, postgres.`,
  );
}
