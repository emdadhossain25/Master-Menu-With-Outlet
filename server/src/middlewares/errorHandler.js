import AppError from '../utils/AppError.js';
import env from '../config/env.js';

export function notFound(req, res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// Express knows this is the error middleware because it has 4 params.
// Every error in the app ends up here, so response shape is always same:
// { error: { message, details? } }
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let details = err.details;

  // postgres errors have a code, map the common ones to proper http status
  // https://www.postgresql.org/docs/current/errcodes-appendix.html
  if (err.code === '23505') {
    status = 409;
    message = 'Duplicate value';
    details = err.detail;
  } else if (err.code === '23503') {
    status = 400;
    message = 'Referenced record does not exist';
    details = err.detail;
  } else if (err.code === '23514') {
    status = 400;
    message = 'Value violates a database rule';
    details = err.constraint;
  }

  if (status >= 500) {
    console.error(err);
    // don't leak internal error text to client in production
    if (env.nodeEnv === 'production') message = 'Internal server error';
  }

  res.status(status).json({ error: { message, ...(details && { details }) } });
}
