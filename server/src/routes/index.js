import { Router } from 'express';
import menuItemRoutes from './menuItem.routes.js';
import outletRoutes from './outlet.routes.js';
import reportRoutes from './report.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

router.use('/menu-items', menuItemRoutes);
router.use('/outlets', outletRoutes);
router.use('/reports', reportRoutes);

export default router;
