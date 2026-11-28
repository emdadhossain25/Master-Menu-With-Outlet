import { Router } from 'express';
import * as controller from '../controllers/report.controller.js';
import { validate } from '../middlewares/validate.js';
import { revenueQuery, topItemsQuery } from '../validators/report.validators.js';

// HQ reporting. Mounted at /api/reports
const router = Router();

// GET /api/reports/revenue?from=2026-11-01&to=2026-12-01
router.get('/revenue', validate({ query: revenueQuery }), controller.revenue);

// GET /api/reports/top-items?outletId=1&limit=5&from=...&to=...
router.get('/top-items', validate({ query: topItemsQuery }), controller.topItems);

export default router;
