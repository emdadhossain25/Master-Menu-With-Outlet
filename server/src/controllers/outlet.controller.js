import * as outletService from '../services/outlet.service.js';
import * as outletMenuService from '../services/outletMenu.service.js';

// ---- outlets ----

export async function list(req, res) {
  res.json({ data: await outletService.list() });
}

export async function getById(req, res) {
  res.json({ data: await outletService.getById(req.valid.params.outletId) });
}

export async function create(req, res) {
  const outlet = await outletService.create(req.valid.body);
  res.status(201).json({ data: outlet });
}

export async function update(req, res) {
  res.json({ data: await outletService.update(req.valid.params.outletId, req.valid.body) });
}

// ---- outlet menu (assignments) ----

export async function getMenu(req, res) {
  const menu = await outletMenuService.getMenu(req.valid.params.outletId, req.valid.query);
  res.json({ data: menu });
}

export async function assignMenuItem(req, res) {
  const assignment = await outletMenuService.assign(req.valid.params.outletId, req.valid.body);
  res.status(201).json({ data: assignment });
}

export async function updateAssignment(req, res) {
  const { outletId, menuItemId } = req.valid.params;
  const assignment = await outletMenuService.updateAssignment(outletId, menuItemId, req.valid.body);
  res.json({ data: assignment });
}

export async function unassignMenuItem(req, res) {
  const { outletId, menuItemId } = req.valid.params;
  await outletMenuService.unassign(outletId, menuItemId);
  res.status(204).end();
}
