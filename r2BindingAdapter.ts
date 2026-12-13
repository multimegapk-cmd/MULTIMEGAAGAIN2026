import type { MediaObject, MediaStorageAdapter } from './types.ts';
import { contentTypeFromKey } from './validation.ts';

export interface CloudflareR2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
    size?: number;
  } | null>;
  list(options?: { prefix?: string; cursor?: string }): Promise<{
    objects: { key: string }[];
    truncated?: boolean;
    cursor?: string;
  }>;
  delete(key: string): Promise<void>;
}

export class CloudflareR2BindingAdapter implements MediaStorageAdapter {
  readonly providerName = 'r2-binding';
  private readonly bucket: CloudflareR2BucketLike;
  private readonly prefix = 'media/';

  constructor(bucket: CloudflareR2BucketLike) {
    this.bucket = bucket;
  }

  async putObject(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    await this.bucket.put(`${this.prefix}${key}`, data, {
      httpMetadata: {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
  }

  async getObject(key: string): Promise<MediaObject | null> {
    const obj = await this.bucket.get(`${this.prefix}${key}`);
    if (!obj) return null;
    const data = await obj.arrayBuffer();
    const contentType = obj.httpMetadata?.contentType || contentTypeFromKey(key);
    return {
      key,
      contentType,
      data,
      sizeBytes: data.byteLength,
    };
  }

  async listObjects(): Promise<string[]> {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.bucket.list({ prefix: this.prefix, cursor });
      for (const obj of page.objects) {
        if (obj.key.startsWith(this.prefix)) {
          keys.push(obj.key.slice(this.prefix.length));
        }
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return keys;
  }

  async deleteObject(key: string): Promise<void> {
    await this.bucket.delete(`${this.prefix}${key}`);
  }
}
