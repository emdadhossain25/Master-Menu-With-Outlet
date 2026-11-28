import { Router } from 'express';
import menuItemRoutes from './menuItem.routes.js';
import outletRoutes from './outlet.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/menu-items', menuItemRoutes);
router.use('/outlets', outletRoutes);

export default router;
