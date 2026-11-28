import { z } from 'zod';
import { id, dateRange, validDateRange, validDateRangeMsg } from './common.js';

export const revenueQuery = z
  .strictObject({ ...dateRange })
  .refine(validDateRange, validDateRangeMsg);

export const topItemsQuery = z
  .strictObject({
    ...dateRange,
    outletId: id.optional(), // one outlet, or all outlets when missing
    limit: z.coerce.number().int().min(1).max(20).default(5),
  })
  .refine(validDateRange, validDateRangeMsg);
