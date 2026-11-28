// Postgres error codes we react to in services.
// https://www.postgresql.org/docs/current/errcodes-appendix.html
export const PG = {
  UNIQUE_VIOLATION: '23505',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
};

// true if err is a postgres error with this code (and constraint name, if given)
export function isPgError(err, code, constraint) {
  return err?.code === code && (!constraint || err.constraint === constraint);
}
