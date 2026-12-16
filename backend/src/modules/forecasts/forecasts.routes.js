import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { forecastsController } from './forecasts.controller.js';
import { generateForecastSchema, latestForecastSchema, trainForecastSchema, } from './forecasts.schema.js';

const router = Router();

router.get('/models', authenticate, forecastsController.models);
router.post('/train', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(trainForecastSchema), forecastsController.train);
router.post('/:productId/generate', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(generateForecastSchema), forecastsController.generate);
router.get('/:productId/latest', authenticate, validate(latestForecastSchema), forecastsController.latest);
router.get('/:productId/accuracy', authenticate, validate(latestForecastSchema), forecastsController.accuracy);

export const forecastsRoutes = router;
