import { Router } from 'express';
import * as controller from '../controllers/outlet.controller.js';
import { validate } from '../middlewares/validate.js';
import inventoryRoutes from './inventory.routes.js';
import saleRoutes from './sale.routes.js';
import {
  outletIdParams,
  createOutletBody,
  updateOutletBody,
  assignmentParams,
  assignMenuItemBody,
  updateAssignmentBody,
  outletMenuQuery,
} from '../validators/outlet.validators.js';

// Mounted at /api/outlets
const router = Router();

// outlets
router.get('/', controller.list);
router.post('/', validate({ body: createOutletBody }), controller.create);
router.get('/:outletId', validate({ params: outletIdParams }), controller.getById);
router.patch(
  '/:outletId',
  validate({ params: outletIdParams, body: updateOutletBody }),
  controller.update,
);

// the outlet's own menu (only items assigned to it, with outlet price + stock)
router.get(
  '/:outletId/menu',
  validate({ params: outletIdParams, query: outletMenuQuery }),
  controller.getMenu,
);

// HQ: assign / re-price / unassign master items for this outlet
router.post(
  '/:outletId/menu-items',
  validate({ params: outletIdParams, body: assignMenuItemBody }),
  controller.assignMenuItem,
);
router.patch(
  '/:outletId/menu-items/:menuItemId',
  validate({ params: assignmentParams, body: updateAssignmentBody }),
  controller.updateAssignment,
);
router.delete(
  '/:outletId/menu-items/:menuItemId',
  validate({ params: assignmentParams }),
  controller.unassignMenuItem,
);

// per-outlet stock
router.use('/:outletId/inventory', inventoryRoutes);

// sales made at this outlet
router.use('/:outletId/sales', saleRoutes);

export default router;
