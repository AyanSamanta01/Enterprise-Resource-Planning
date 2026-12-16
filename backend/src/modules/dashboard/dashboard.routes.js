import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { dashboardController } from './dashboard.controller.js';

const router = Router();

router.get('/kpis', authenticate, dashboardController.kpis);

export const dashboardRoutes = router;
