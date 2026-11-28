import 'dotenv/config';

// all env vars are read here once, rest of the app imports from this file
// so we never sprinkle process.env everywhere
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
  corsOrigin: process.env.CORS_ORIGIN || '*',
  // true on hosted Postgres (Render), false for local docker
  databaseSsl: process.env.DATABASE_SSL === 'true',
};

if (!env.databaseUrl) {
  // fail fast, better than crashing later on first query
  console.error('DATABASE_URL is missing. Copy .env.example to .env and fill it.');
  process.exit(1);
}

export default env;
