import * as reportService from '../services/report.service.js';

export async function revenue(req, res) {
  const { outlets, summary } = await reportService.revenueByOutlet(req.valid.query);
  res.json({ data: outlets, meta: summary });
}

export async function topItems(req, res) {
  res.json({ data: await reportService.topItemsByOutlet(req.valid.query) });
}
