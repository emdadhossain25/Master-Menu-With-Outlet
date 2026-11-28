import { z } from 'zod';
import { id, money, boolString, pagination, notEmpty, notEmptyMsg } from './common.js';

// strictObject = unknown keys are an error (catches typos like "basePrise")
const fields = {
  sku: z.string().trim().min(1).max(40).toUpperCase(),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).nullable(),
  category: z.string().trim().min(1).max(60).nullable(),
  basePrice: money,
  isActive: z.boolean(),
};

export const menuItemIdParams = z.strictObject({ id });

export const listMenuItemsQuery = z.strictObject({
  search: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  isActive: boolString.optional(),
  ...pagination,
});

export const createMenuItemBody = z.strictObject({
  sku: fields.sku,
  name: fields.name,
  basePrice: fields.basePrice,
  description: fields.description.optional(),
  category: fields.category.optional(),
  isActive: fields.isActive.optional(),
});

export const updateMenuItemBody = z.strictObject(fields).partial().refine(notEmpty, notEmptyMsg);
