import * as outletRepo from '../repositories/outlet.repository.js';
import AppError from '../utils/AppError.js';
import { PG, isPgError } from '../utils/pgErrors.js';

export async function list() {
  return outletRepo.findAll();
}

export async function getById(id) {
  const outlet = await outletRepo.findById(id);
  if (!outlet) throw AppError.notFound(`Outlet ${id} not found`);
  return outlet;
}

export async function create(data) {
  try {
    return await outletRepo.insert(data);
  } catch (err) {
    throw translateError(err, data.code);
  }
}

export async function update(id, changes) {
  try {
    const outlet = await outletRepo.update(id, changes);
    if (!outlet) throw AppError.notFound(`Outlet ${id} not found`);
    return outlet;
  } catch (err) {
    throw translateError(err, changes.code);
  }
}

// No delete on purpose: outlets with sales must never disappear
// (the FK from sales is RESTRICT anyway). Closing an outlet = isActive false.

function translateError(err, code) {
  if (isPgError(err, PG.UNIQUE_VIOLATION, 'outlets_code_key')) {
    return AppError.conflict(`Outlet code "${code}" already exists`);
  }
  return err;
}
