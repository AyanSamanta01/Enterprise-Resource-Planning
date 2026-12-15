import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { pricesController } from './prices.controller';
import {
  bulkPricesSchema,
  createPriceSchema,
  priceHistorySchema,
  vendorComparisonSchema,
} from './prices.schema';

const router = Router();

router.post(
  '/',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(createPriceSchema),
  pricesController.create
);
router.post(
  '/bulk',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(bulkPricesSchema),
  pricesController.bulkIngest
);
router.get(
  '/:productId/history',
  authenticate,
  validate(priceHistorySchema),
  pricesController.history
);
router.get(
  '/:productId/vendors',
  authenticate,
  validate(vendorComparisonSchema),
  pricesController.vendors
);

export const pricesRoutes = router;
