import pg from 'pg';
import env from '../config/env.js';

// pg returns NUMERIC and BIGINT as strings by default, because JS numbers
// can't hold every value of those types exactly. For our sizes it's safe:
// - NUMERIC(12,2) money values are far below 2^53
// - BIGSERIAL ids / COUNT(*) won't reach 2^53 in this app
// All money math happens in SQL; JS only displays the result.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => (v === null ? null : parseInt(v, 10)));

// One pool for the whole app (like a singleton DB instance in Hilt/Room).
// A pool keeps a few open connections and lends them out per query,
// so we don't pay the TCP + auth cost on every request.
const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  max: 10,
  // hosted Postgres (Render) needs SSL; local docker doesn't
  ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => {
  // an idle connection died (db restart etc). Pool will replace it.
  console.error('Unexpected Postgres pool error', err);
});

// simple query helper for single statements: query('SELECT ... WHERE id = $1', [id])
export function query(text, params) {
  return pool.query(text, params);
}

// Runs fn inside BEGIN/COMMIT on ONE dedicated connection.
// fn receives that client and must use it for every query in the transaction
// (pool.query could pick a different connection = outside the transaction).
// Any throw => ROLLBACK, and the error goes on to the error middleware.
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release(); // always give the connection back to the pool
  }
}

export default pool;
