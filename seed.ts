import dotenv from 'dotenv';
import { getPool, runMigrations, seedInitialData } from '../backend/db.ts';

dotenv.config();

async function main() {
  const pool = getPool();
  try {
    await runMigrations(pool);
    await seedInitialData(pool);
    console.log('MULTI MEGA PostgreSQL seed completed successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
