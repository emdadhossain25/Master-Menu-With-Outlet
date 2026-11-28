import * as inventoryRepo from '../repositories/inventory.repository.js';
import * as outletRepo from '../repositories/outlet.repository.js';
import AppError from '../utils/AppError.js';

async function ensureOutletExists(outletId) {
  const outlet = await outletRepo.findById(outletId);
  if (!outlet) throw AppError.notFound(`Outlet ${outletId} not found`);
}

function notAssigned(outletId, menuItemId) {
  return AppError.notFound(`Menu item ${menuItemId} is not assigned to outlet ${outletId}`);
}

export async function listForOutlet(outletId, filters) {
  await ensureOutletExists(outletId);
  return inventoryRepo.findByOutlet(outletId, filters);
}

export async function setQuantity(outletId, menuItemId, quantity) {
  const row = await inventoryRepo.setQuantity(outletId, menuItemId, quantity);
  if (!row) throw notAssigned(outletId, menuItemId);
  return inventoryRepo.findOne(outletId, menuItemId);
}

export async function adjust(outletId, menuItemId, delta) {
  const row = await inventoryRepo.adjustQuantity(outletId, menuItemId, delta);
  if (row) return inventoryRepo.findOne(outletId, menuItemId);

  // The UPDATE matched nothing. Two possible reasons, tell the client which:
  const current = await inventoryRepo.findOne(outletId, menuItemId);
  if (!current) throw notAssigned(outletId, menuItemId);
  throw AppError.conflict('Insufficient stock', {
    menuItemId,
    available: current.quantity,
    requested: -delta,
  });
}
