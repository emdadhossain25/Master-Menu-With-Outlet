import { z } from 'zod';
import { id, pagination } from './common.js';

export const outletSalesParams = z.strictObject({ outletId: id });
export const saleParams = z.strictObject({ outletId: id, saleId: id });

export const createSaleBody = z.strictObject({
  items: z
    .array(
      z.strictObject({
        menuItemId: id,
        quantity: z.number().int().min(1).max(1000),
      }),
    )
    .min(1, 'A sale needs at least one item')
    .max(50),
});

// ?from=2026-11-01&to=2026-12-01  (to is exclusive)
export const listSalesQuery = z
  .strictObject({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    ...pagination,
  })
  .refine((q) => !q.from || !q.to || q.from < q.to, {
    message: '"from" must be before "to"',
    path: ['from'],
  });
