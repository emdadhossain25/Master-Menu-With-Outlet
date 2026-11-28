import { Router } from 'express';
import * as controller from '../controllers/sale.controller.js';
import { validate } from '../middlewares/validate.js';
import {
  outletSalesParams,
  saleParams,
  createSaleBody,
  listSalesQuery,
} from '../validators/sale.validators.js';

// Mounted at /api/outlets/:outletId/sales
const router = Router({ mergeParams: true });

router.post(
  '/',
  validate({ params: outletSalesParams, body: createSaleBody }),
  controller.create,
);
router.get(
  '/',
  validate({ params: outletSalesParams, query: listSalesQuery }),
  controller.list,
);
router.get('/:saleId', validate({ params: saleParams }), controller.getById);

export default router;
