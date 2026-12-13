import crypto from 'node:crypto';
import type { MediaObject, MediaStorageAdapter } from './types.ts';
import { contentTypeFromKey } from './validation.ts';

export interface S3StorageConfig {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
  keyPrefix?: string;
  providerLabel?: string;
}

function sha256Hex(data: string | Uint8Array): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeS3Path(pathStr: string): string {
  return pathStr
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Lightweight, zero-bloat AWS Signature Version 4 S3-compatible client.
 * Works identically on Node.js, Vercel, Netlify Functions, and Cloudflare Workers
 * against AWS S3, Cloudflare R2, Backblaze B2, Supabase Storage S3, MinIO, and DO Spaces.
 */
export class S3CompatibleStorageAdapter implements MediaStorageAdapter {
  readonly providerName: string;
  private readonly cfg: S3StorageConfig;
  private readonly prefix: string;

  constructor(cfg: S3StorageConfig) {
    this.cfg = cfg;
    this.providerName = cfg.providerLabel || 's3';
    this.prefix = (cfg.keyPrefix ?? 'media').replace(/^\/+|\/+$/g, '');
  }

  private fullKey(key: string): string {
    return this.prefix ? `${this.prefix}/${key}` : key;
  }

  private stripPrefix(full: string): string {
    if (!this.prefix) return full;
    const p = `${this.prefix}/`;
    return full.startsWith(p) ? full.slice(p.length) : full;
  }

  private buildTargetUrl(objectKey?: string, query?: Record<string, string>): URL {
    const cleanEndpoint = this.cfg.endpoint?.trim().replace(/\/+$/, '');
    const region = this.cfg.region?.trim() || 'us-east-1';

    let base: URL;
    let pathnamePrefix = '';
    if (cleanEndpoint) {
      const parsed = new URL(cleanEndpoint);
      if (this.cfg.forcePathStyle) {
        base = new URL(`${parsed.protocol}//${parsed.host}`);
        pathnamePrefix = `${parsed.pathname.replace(/\/+$/, '')}/${this.cfg.bucket}`;
      } else {
        base = new URL(`${parsed.protocol}//${this.cfg.bucket}.${parsed.host}`);
        pathnamePrefix = parsed.pathname.replace(/\/+$/, '');
      }
    } else {
      if (this.cfg.forcePathStyle) {
        base = new URL(`https://s3.${region}.amazonaws.com`);
        pathnamePrefix = `/${this.cfg.bucket}`;
      } else {
        base = new URL(`https://${this.cfg.bucket}.s3.${region}.amazonaws.com`);
      }
    }

    const encodedKey = objectKey ? `/${encodeS3Path(objectKey)}` : '/';
    const url = new URL(`${pathnamePrefix}${encodedKey}`.replace(/\/+/g, '/'), base);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        url.searchParams.set(k, v);
      }
    }
    return url;
  }

  private async signedFetch(
    method: 'GET' | 'PUT' | 'DELETE',
    url: URL,
    payload: Uint8Array | string = '',
    extraHeaders: Record<string, string> = {},
  ): Promise<Response> {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const region = this.cfg.region?.trim() || 'us-east-1';
    const service = 's3';

    const payloadBytes = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
    const payloadHash = sha256Hex(payloadBytes);

    const headersLower: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    for (const [k, v] of Object.entries(extraHeaders)) {
      headersLower[k.toLowerCase()] = v.trim();
    }

    const sortedHeaderKeys = Object.keys(headersLower).sort();
    const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${headersLower[k]}\n`).join('');
    const signedHeaders = sortedHeaderKeys.join(';');

    const sortedParams = [...url.searchParams.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    );
    const canonicalQuery = sortedParams
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    const canonicalRequest = [
      method,
      url.pathname || '/',
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.cfg.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, service);
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign)
      .digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${this.cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const fetchHeaders: Record<string, string> = {
      Authorization: authorization,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...extraHeaders,
    };

    const bodyInit =
      method === 'PUT'
        ? (payloadBytes.buffer.slice(
            payloadBytes.byteOffset,
            payloadBytes.byteOffset + payloadBytes.byteLength,
          ) as ArrayBuffer)
        : undefined;

    return fetch(url.toString(), {
      method,
      headers: fetchHeaders,
      body: bodyInit,
    });
  }

  async putObject(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    const objectKey = this.fullKey(key);
    const url = this.buildTargetUrl(objectKey);
    const res = await this.signedFetch('PUT', url, new Uint8Array(data), {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(`S3 upload failed (${res.status}): ${msg}`);
    }
  }

  async getObject(key: string): Promise<MediaObject | null> {
    const objectKey = this.fullKey(key);
    const url = this.buildTargetUrl(objectKey);
    const res = await this.signedFetch('GET', url);
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`S3 fetch failed (${res.status}).`);
    }
    const data = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || contentTypeFromKey(key);
    return {
      key,
      contentType,
      data,
      sizeBytes: data.byteLength,
    };
  }

  async listObjects(): Promise<string[]> {
    const query: Record<string, string> = { 'list-type': '2' };
    if (this.prefix) {
      query.prefix = `${this.prefix}/`;
    }
    const url = this.buildTargetUrl(undefined, query);
    const res = await this.signedFetch('GET', url);
    if (!res.ok) {
      const msg = await res.text().catch(() => res.statusText);
      throw new Error(`S3 list failed (${res.status}): ${msg}`);
    }
    const xml = await res.text();
    const keys: string[] = [];
    const regex = /<Key>([^<]+)<\/Key>/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(xml)) !== null) {
      const raw = m[1]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
      const stripped = this.stripPrefix(raw);
      if (stripped && !stripped.endsWith('/')) {
        keys.push(stripped);
      }
    }
    return keys;
  }

  async deleteObject(key: string): Promise<void> {
    const objectKey = this.fullKey(key);
    const url = this.buildTargetUrl(objectKey);
    const res = await this.signedFetch('DELETE', url);
    if (!res.ok && res.status !== 404) {
      throw new Error(`S3 delete failed (${res.status}).`);
    }
  }
}
