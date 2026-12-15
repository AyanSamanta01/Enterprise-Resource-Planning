import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { forecastsController } from './forecasts.controller';
import {
  generateForecastSchema,
  latestForecastSchema,
  trainForecastSchema,
} from './forecasts.schema';

const router = Router();

router.get('/models', authenticate, forecastsController.models);
router.post(
  '/train',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(trainForecastSchema),
  forecastsController.train
);
router.post(
  '/:productId/generate',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(generateForecastSchema),
  forecastsController.generate
);
router.get(
  '/:productId/latest',
  authenticate,
  validate(latestForecastSchema),
  forecastsController.latest
);

export const forecastsRoutes = router;
