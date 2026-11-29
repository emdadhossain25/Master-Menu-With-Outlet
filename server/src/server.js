import app from './app.js';
import env from './config/env.js';
import pool from './db/pool.js';

const server = app.listen(env.port, () => {
  console.log(`POS API running on http://localhost:${env.port} (${env.nodeEnv})`);
});

// Docker / Render stop a container by sending SIGTERM (Ctrl+C sends SIGINT).
// Stop taking new requests, let in-flight ones (e.g. a sale transaction)
// finish, close the DB pool, then exit. Without this Docker waits 10s and
// kills the process mid-request.
function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  // safety net: don't hang forever on a stuck connection
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
