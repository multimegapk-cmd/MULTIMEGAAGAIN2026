import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import {
  ensureDatabaseReady,
  getPool,
  importStoreBackup,
  type StoreBackupPayload,
} from '../backend/db.ts';

dotenv.config();

function getArg(flag: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : undefined;
}

async function main() {
  const fileArg = getArg('--file');
  if (!fileArg) {
    throw new Error('Usage: npm run db:restore -- --file=backups/multimega-backup.json [--mode=merge|replace]');
  }
  const mode = getArg('--mode') === 'replace' ? 'replace' : 'merge';
  const filePath = path.resolve(process.cwd(), fileArg);
  const raw = fs.readFileSync(filePath, 'utf8');
  const payload = JSON.parse(raw) as StoreBackupPayload;

  const pool = getPool();
  try {
    await ensureDatabaseReady(pool);
    const result = await importStoreBackup(pool, payload, mode);
    console.log(`Restore (${mode} mode) completed successfully:`, result);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Restore failed:', err);
  process.exit(1);
});
