import * as menuItemService from '../services/menuItem.service.js';

// Controllers are thin: take the validated input from req.valid,
// call the service, pick the status code, send json.
// No try/catch needed - Express 5 forwards a rejected promise from an
// async handler to the error middleware by itself.

export async function list(req, res) {
  const { limit, offset } = req.valid.query;
  const { items, total } = await menuItemService.list(req.valid.query);
  res.json({ data: items, meta: { total, limit, offset } });
}

export async function getById(req, res) {
  res.json({ data: await menuItemService.getById(req.valid.params.id) });
}

export async function create(req, res) {
  const item = await menuItemService.create(req.valid.body);
  res.status(201).json({ data: item });
}

export async function update(req, res) {
  res.json({ data: await menuItemService.update(req.valid.params.id, req.valid.body) });
}

export async function remove(req, res) {
  await menuItemService.remove(req.valid.params.id);
  res.status(204).end();
}
