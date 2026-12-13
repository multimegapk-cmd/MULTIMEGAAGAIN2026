import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { buildStoreBackup, ensureDatabaseReady, getPool } from '../backend/db.ts';

dotenv.config();

function getArg(flag: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`${flag}=`));
  return hit ? hit.slice(flag.length + 1) : undefined;
}

async function main() {
  const pool = getPool();
  try {
    await ensureDatabaseReady(pool);
    const includeOrders = getArg('--includeOrders') !== 'false';
    const outArg =
      getArg('--out') ||
      `backups/multimega-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const outPath = path.resolve(process.cwd(), outArg);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });

    const payload = await buildStoreBackup(pool, includeOrders);
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`Backup written to ${outPath}`);
    console.log(
      `Summary: ${payload.categories?.length || 0} categories, ${payload.products?.length || 0} products, ${payload.orders?.length || 0} orders.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
