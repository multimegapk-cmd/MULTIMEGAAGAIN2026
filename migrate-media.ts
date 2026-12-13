import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { ensureDatabaseReady, getPool } from '../backend/db.ts';
import { createStorageAdapter } from '../backend/storage/factory.ts';
import type { MediaObject, MediaStorageAdapter } from '../backend/storage/types.ts';
import { contentTypeFromKey, isValidMediaKey } from '../backend/storage/validation.ts';

dotenv.config();

function getArg(flag: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : undefined;
}

class LocalFolderMigrationAdapter implements MediaStorageAdapter {
  readonly providerName = 'dir';
  private readonly dir: string;

  constructor(dirPath: string) {
    this.dir = path.resolve(process.cwd(), dirPath);
    fs.mkdirSync(this.dir, { recursive: true });
  }

  async putObject(key: string, data: ArrayBuffer): Promise<void> {
    if (!isValidMediaKey(key)) return;
    fs.writeFileSync(path.join(this.dir, key), Buffer.from(data));
  }

  async getObject(key: string): Promise<MediaObject | null> {
    if (!isValidMediaKey(key)) return null;
    const target = path.join(this.dir, key);
    if (!fs.existsSync(target)) return null;
    const buf = fs.readFileSync(target);
    return {
      key,
      contentType: contentTypeFromKey(key),
      data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer,
      sizeBytes: buf.byteLength,
    };
  }

  async listObjects(): Promise<string[]> {
    return fs.readdirSync(this.dir).filter((f) => isValidMediaKey(f));
  }

  async deleteObject(key: string): Promise<void> {
    const target = path.join(this.dir, key);
    if (fs.existsSync(target)) fs.unlinkSync(target);
  }
}

async function main() {
  const fromSpec = getArg('--from');
  const toSpec = getArg('--to');
  if (!fromSpec || !toSpec) {
    throw new Error(
      'Usage: npm run media:migrate -- --from=<r2|s3|postgres|dir:./media-export> --to=<...>',
    );
  }

  const pool = getPool();
  try {
    await ensureDatabaseReady(pool);

    const openAdapter = (spec: string): MediaStorageAdapter => {
      if (spec.startsWith('dir:')) {
        return new LocalFolderMigrationAdapter(spec.slice('dir:'.length));
      }
      return createStorageAdapter({ provider: spec, pool });
    };

    const source = openAdapter(fromSpec);
    const dest = openAdapter(toSpec);

    const keys = await source.listObjects();
    console.log(`Found ${keys.length} media object(s) in ${fromSpec}. Migrating to ${toSpec}...`);

    let migrated = 0;
    let skipped = 0;
    for (const key of keys) {
      if (!isValidMediaKey(key)) {
        skipped += 1;
        continue;
      }
      const existing = await dest.getObject(key);
      if (existing) {
        skipped += 1;
        continue;
      }
      const item = await source.getObject(key);
      if (!item) continue;
      await dest.putObject(key, item.data, item.contentType);
      migrated += 1;
    }

    console.log(`Media migration finished: ${migrated} transferred, ${skipped} already present/skipped.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Media migration failed:', err);
  process.exit(1);
});
