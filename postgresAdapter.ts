import type { DbPoolLike } from '../db.ts';
import type { MediaObject, MediaStorageAdapter } from './types.ts';

export class PostgresMediaStorageAdapter implements MediaStorageAdapter {
  readonly providerName = 'postgres';
  private readonly pool: DbPoolLike;

  constructor(pool: DbPoolLike) {
    this.pool = pool;
  }

  async putObject(key: string, data: ArrayBuffer, contentType: string): Promise<void> {
    const buf = Buffer.from(data);
    await this.pool.query(
      `INSERT INTO media_assets (key, content_type, data, size_bytes)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) DO UPDATE SET
         content_type = EXCLUDED.content_type,
         data = EXCLUDED.data,
         size_bytes = EXCLUDED.size_bytes`,
      [key, contentType, buf, buf.byteLength],
    );
  }

  async getObject(key: string): Promise<MediaObject | null> {
    const res = await this.pool.query<{
      key: string;
      content_type: string;
      data: Uint8Array | Buffer;
      size_bytes: number;
    }>('SELECT key, content_type, data, size_bytes FROM media_assets WHERE key = $1', [key]);

    const row = res.rows[0];
    if (!row) return null;

    const raw = row.data;
    const u8 = raw instanceof Uint8Array ? raw : new Uint8Array(Buffer.from(raw));
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;

    return {
      key: String(row.key),
      contentType: String(row.content_type),
      data: ab,
      sizeBytes: Number(row.size_bytes || ab.byteLength),
    };
  }

  async listObjects(): Promise<string[]> {
    const res = await this.pool.query<{ key: string }>(
      'SELECT key FROM media_assets ORDER BY created_at ASC',
    );
    return res.rows.map((r) => String(r.key));
  }

  async deleteObject(key: string): Promise<void> {
    await this.pool.query('DELETE FROM media_assets WHERE key = $1', [key]);
  }
}
