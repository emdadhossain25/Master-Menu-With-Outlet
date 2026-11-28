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

// PATCH bodies: every field optional, but sending {} makes no sense
export const notEmpty = (obj) => Object.keys(obj).length > 0;
export const notEmptyMsg = { message: 'Provide at least one field to update' };
