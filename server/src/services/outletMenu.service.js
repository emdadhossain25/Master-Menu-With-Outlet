import { withTransaction } from '../db/pool.js';
import * as outletRepo from '../repositories/outlet.repository.js';
import * as menuItemRepo from '../repositories/menuItem.repository.js';
import * as outletMenuRepo from '../repositories/outletMenu.repository.js';
import * as inventoryRepo from '../repositories/inventory.repository.js';
import AppError from '../utils/AppError.js';
import { PG, isPgError } from '../utils/pgErrors.js';

// HQ assigns master items to outlets and sets per-outlet prices.
// Outlets read their own menu from here.

async function ensureOutletExists(outletId, db) {
  const outlet = await outletRepo.findById(outletId, db);
  if (!outlet) throw AppError.notFound(`Outlet ${outletId} not found`);
  return outlet;
}

export async function getMenu(outletId, { includeUnavailable }) {
  await ensureOutletExists(outletId);
  return outletMenuRepo.findMenuForOutlet(outletId, { onlySellable: !includeUnavailable });
}

// Assignment + its stock row must be created together: an assigned item
// without an inventory row would break the sale flow later. So one transaction.
export async function assign(outletId, { menuItemId, priceOverride, isAvailable, initialStock }) {
  try {
    return await withTransaction(async (client) => {
      await ensureOutletExists(outletId, client);

      const menuItem = await menuItemRepo.findById(menuItemId, client);
      if (!menuItem) throw AppError.notFound(`Menu item ${menuItemId} not found`);
      if (!menuItem.isActive) {
        throw AppError.badRequest(`Menu item ${menuItemId} is inactive and cannot be assigned`);
      }

      const assignment = await outletMenuRepo.insert(
        { outletId, menuItemId, priceOverride, isAvailable },
        client,
      );
      const { quantity } = await inventoryRepo.insert(
        { outletId, menuItemId, quantity: initialStock ?? 0 },
        client,
      );

      return {
        ...assignment,
        price: priceOverride ?? menuItem.basePrice,
        stock: quantity,
      };
    });
  } catch (err) {
    if (isPgError(err, PG.UNIQUE_VIOLATION, 'uq_outlet_menu_item')) {
      throw AppError.conflict(`Menu item ${menuItemId} is already assigned to outlet ${outletId}`);
    }
    throw err;
  }
}

export async function updateAssignment(outletId, menuItemId, changes) {
  const assignment = await outletMenuRepo.update(outletId, menuItemId, changes);
  if (!assignment) {
    throw AppError.notFound(`Menu item ${menuItemId} is not assigned to outlet ${outletId}`);
  }
  return assignment;
}

// Also deletes the outlet's stock row (FK ON DELETE CASCADE).
// Past sales are untouched: sale_items point to menu_items, not to the assignment.
export async function unassign(outletId, menuItemId) {
  const removed = await outletMenuRepo.remove(outletId, menuItemId);
  if (!removed) {
    throw AppError.notFound(`Menu item ${menuItemId} is not assigned to outlet ${outletId}`);
  }
}
