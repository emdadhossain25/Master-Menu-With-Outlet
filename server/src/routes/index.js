import { Router } from 'express';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// feature routes will be mounted here, e.g.
// router.use('/menu-items', menuItemRoutes);

export default router;
