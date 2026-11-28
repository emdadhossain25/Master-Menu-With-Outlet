import { z } from 'zod';

// URL params always arrive as strings, coerce turns "12" into 12
export const id = z.coerce.number().int().positive();

// money: max 2 decimals, fits NUMERIC(10,2)
export const money = z.number().nonnegative().multipleOf(0.01).max(99999999.99);

// query strings: "true"/"false" -> boolean (z.coerce.boolean would turn "false" into true)
export const boolString = z.enum(['true', 'false']).transform((v) => v === 'true');

export const pagination = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
};

// ?from=2026-11-01&to=2026-12-01  (from inclusive, to exclusive)
const date = z.coerce.date({ error: 'Invalid date, use YYYY-MM-DD or ISO 8601' });
export const dateRange = {
  from: date.optional(),
  to: date.optional(),
};
export const validDateRange = (q) => !q.from || !q.to || q.from < q.to;
export const validDateRangeMsg = { message: '"from" must be before "to"', path: ['from'] };

// PATCH bodies: every field optional, but sending {} makes no sense
export const notEmpty = (obj) => Object.keys(obj).length > 0;
export const notEmptyMsg = { message: 'Provide at least one field to update' };
