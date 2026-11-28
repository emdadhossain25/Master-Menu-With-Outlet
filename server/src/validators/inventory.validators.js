import { z } from 'zod';
import { id } from './common.js';

const MAX_STOCK = 1_000_000;

export const outletInventoryParams = z.strictObject({ outletId: id });
export const inventoryItemParams = z.strictObject({ outletId: id, menuItemId: id });

export const listInventoryQuery = z.strictObject({
  // ?lowStock=5 -> only items with 5 or fewer left
  lowStock: z.coerce.number().int().min(0).optional(),
});

export const setStockBody = z.strictObject({
  quantity: z.number().int().min(0).max(MAX_STOCK),
});

export const adjustStockBody = z.strictObject({
  delta: z
    .number()
    .int()
    .min(-MAX_STOCK)
    .max(MAX_STOCK)
    .refine((d) => d !== 0, { message: 'delta must not be 0' }),
});
