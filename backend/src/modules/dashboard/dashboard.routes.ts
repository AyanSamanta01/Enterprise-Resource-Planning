import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { dashboardController } from './dashboard.controller';

const router = Router();

router.get('/kpis', authenticate, dashboardController.kpis);

export const dashboardRoutes = router;
