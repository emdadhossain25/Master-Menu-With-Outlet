import * as inventoryService from '../services/inventory.service.js';

export async function list(req, res) {
  const items = await inventoryService.listForOutlet(req.valid.params.outletId, {
    maxQuantity: req.valid.query.lowStock,
  });
  res.json({ data: items });
}

export async function set(req, res) {
  const { outletId, menuItemId } = req.valid.params;
  const row = await inventoryService.setQuantity(outletId, menuItemId, req.valid.body.quantity);
  res.json({ data: row });
}

export async function adjust(req, res) {
  const { outletId, menuItemId } = req.valid.params;
  const row = await inventoryService.adjust(outletId, menuItemId, req.valid.body.delta);
  res.json({ data: row });
}
