import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { reportsController } from './reports.controller.js';

const router = Router();

router.get('/inventory.csv', authenticate, reportsController.inventoryCsv);
router.get('/forecasts.csv', authenticate, reportsController.forecastsCsv);

export const reportsRoutes = router;
