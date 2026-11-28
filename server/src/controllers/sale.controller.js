import * as saleService from '../services/sale.service.js';

export async function create(req, res) {
  const sale = await saleService.createSale(req.valid.params.outletId, req.valid.body);
  res.status(201).json({ data: sale });
}

export async function list(req, res) {
  const { limit, offset } = req.valid.query;
  const { sales, total } = await saleService.listSales(req.valid.params.outletId, req.valid.query);
  res.json({ data: sales, meta: { total, limit, offset } });
}

export async function getById(req, res) {
  const { outletId, saleId } = req.valid.params;
  res.json({ data: await saleService.getSale(outletId, saleId) });
}
