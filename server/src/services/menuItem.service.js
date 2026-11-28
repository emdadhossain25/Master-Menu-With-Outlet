import * as menuItemRepo from '../repositories/menuItem.repository.js';
import AppError from '../utils/AppError.js';
import { PG, isPgError } from '../utils/pgErrors.js';

// Business rules for the HQ master menu (like a UseCase / domain service).
// Knows nothing about HTTP (no req/res) and nothing about SQL text.

export async function list(filters) {
  return menuItemRepo.findAll(filters);
}

export async function getById(id) {
  const item = await menuItemRepo.findById(id);
  if (!item) throw AppError.notFound(`Menu item ${id} not found`);
  return item;
}

export async function create(data) {
  try {
    return await menuItemRepo.insert(data);
  } catch (err) {
    throw translateError(err, data.sku);
  }
}

export async function update(id, changes) {
  try {
    const item = await menuItemRepo.update(id, changes);
    if (!item) throw AppError.notFound(`Menu item ${id} not found`);
    return item;
  } catch (err) {
    throw translateError(err, changes.sku);
  }
}

export async function remove(id) {
  try {
    const deleted = await menuItemRepo.remove(id);
    if (!deleted) throw AppError.notFound(`Menu item ${id} not found`);
  } catch (err) {
    // sale_items -> menu_items is ON DELETE RESTRICT: sold items can't be deleted
    if (isPgError(err, PG.FOREIGN_KEY_VIOLATION)) {
      throw AppError.conflict(
        'Menu item has sales history and cannot be deleted. Set isActive=false instead.',
      );
    }
    throw err;
  }
}

function translateError(err, sku) {
  if (isPgError(err, PG.UNIQUE_VIOLATION, 'menu_items_sku_key')) {
    return AppError.conflict(`SKU "${sku}" already exists`);
  }
  return err;
}
