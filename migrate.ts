import dotenv from 'dotenv';
import { getPool, runMigrations } from '../backend/db.ts';

dotenv.config();

async function main() {
  const pool = getPool();
  try {
    await runMigrations(pool);
    console.log('MULTI MEGA PostgreSQL migrations completed successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
