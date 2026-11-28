import { z } from 'zod';
import { id, money, boolString, notEmpty, notEmptyMsg } from './common.js';

const outletFields = {
  // used as receipt prefix, so keep it simple: letters, digits, dash
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,20}$/, 'Use 2-20 letters, digits or dashes'),
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(500).nullable(),
  isActive: z.boolean(),
};

export const outletIdParams = z.strictObject({ outletId: id });

export const createOutletBody = z.strictObject({
  code: outletFields.code,
  name: outletFields.name,
  address: outletFields.address.optional(),
  isActive: outletFields.isActive.optional(),
});

export const updateOutletBody = z
  .strictObject(outletFields)
  .partial()
  .refine(notEmpty, notEmptyMsg);

// ---- assignment of master items to an outlet ----

export const assignmentParams = z.strictObject({ outletId: id, menuItemId: id });

export const assignMenuItemBody = z.strictObject({
  menuItemId: id,
  priceOverride: money.nullable().optional(), // null / missing = use base price
  isAvailable: z.boolean().optional(),
  initialStock: z.number().int().min(0).max(1_000_000).optional(),
});

export const updateAssignmentBody = z
  .strictObject({
    priceOverride: money.nullable(), // send null to go back to base price
    isAvailable: z.boolean(),
  })
  .partial()
  .refine(notEmpty, notEmptyMsg);

export const outletMenuQuery = z.strictObject({
  // HQ wants to see everything assigned; the till only wants what can be sold
  includeUnavailable: boolString.default(false),
});
