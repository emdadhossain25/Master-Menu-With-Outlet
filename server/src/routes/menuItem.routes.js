import { Router } from 'express';
import * as controller from '../controllers/menuItem.controller.js';
import { validate } from '../middlewares/validate.js';
import {
  menuItemIdParams,
  listMenuItemsQuery,
  createMenuItemBody,
  updateMenuItemBody,
} from '../validators/menuItem.validators.js';

// HQ master menu. Mounted at /api/menu-items
const router = Router();

router.get('/', validate({ query: listMenuItemsQuery }), controller.list);
router.post('/', validate({ body: createMenuItemBody }), controller.create);
router.get('/:id', validate({ params: menuItemIdParams }), controller.getById);
router.patch(
  '/:id',
  validate({ params: menuItemIdParams, body: updateMenuItemBody }),
  controller.update,
);
router.delete('/:id', validate({ params: menuItemIdParams }), controller.remove);

export default router;
