// Loads demo data from seeds/seed.sql (it TRUNCATEs first!).
// usage: npm run db:seed
// Refuses to run in production unless ALLOW_SEED=true is set on purpose
// (we'll set that once on Render for the demo instance).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import pool from './pool.js';

const seedFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'seeds', 'seed.sql');

async function seed() {
  if (env.nodeEnv === 'production' && process.env.ALLOW_SEED !== 'true') {
    throw new Error('Seeding wipes all data. Set ALLOW_SEED=true to run it in production.');
  }

  const sql = await fs.readFile(seedFile, 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('Seed data loaded.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

seed()
  .catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
