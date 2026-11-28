import { Router } from 'express';
import * as controller from '../controllers/inventory.controller.js';
import { validate } from '../middlewares/validate.js';
import {
  outletInventoryParams,
  inventoryItemParams,
  listInventoryQuery,
  setStockBody,
  adjustStockBody,
} from '../validators/inventory.validators.js';

// Mounted at /api/outlets/:outletId/inventory (see outlet.routes.js).
// mergeParams: true lets this router see :outletId from the parent path,
// without it req.params.outletId would be undefined here.
const router = Router({ mergeParams: true });

router.get(
  '/',
  validate({ params: outletInventoryParams, query: listInventoryQuery }),
  controller.list,
);

// absolute: "we counted, there are 40" (idempotent -> PUT)
router.put(
  '/:menuItemId',
  validate({ params: inventoryItemParams, body: setStockBody }),
  controller.set,
);

// relative: "+20 delivered" / "-2 wasted" (not idempotent -> POST)
router.post(
  '/:menuItemId/adjust',
  validate({ params: inventoryItemParams, body: adjustStockBody }),
  controller.adjust,
);

export default router;
