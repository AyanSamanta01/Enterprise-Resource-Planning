import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { pricesController } from './prices.controller.js';
import { bulkPricesSchema, createPriceSchema, priceHistorySchema, vendorComparisonSchema, } from './prices.schema.js';

const router = Router();

router.post('/', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(createPriceSchema), pricesController.create);
router.post('/bulk', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(bulkPricesSchema), pricesController.bulkIngest);
router.get('/:productId/history', authenticate, validate(priceHistorySchema), pricesController.history);
router.get('/:productId/vendors', authenticate, validate(vendorComparisonSchema), pricesController.vendors);

export const pricesRoutes = router;
