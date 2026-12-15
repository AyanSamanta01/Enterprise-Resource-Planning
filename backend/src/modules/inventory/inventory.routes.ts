import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { inventoryController } from './inventory.controller';
import {
  createMovementSchema,
  listMovementsSchema,
  productMovementsSchema,
  reservationSchema,
} from './inventory.schema';

const router = Router();

router.get('/overview', authenticate, inventoryController.overview);
router.get(
  '/movements',
  authenticate,
  validate(listMovementsSchema),
  inventoryController.listMovements
);
router.post(
  '/movements',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(createMovementSchema),
  inventoryController.recordMovement
);
router.post(
  '/reservations',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(reservationSchema),
  inventoryController.updateReservation
);
router.get(
  '/:productId/movements',
  authenticate,
  validate(productMovementsSchema),
  inventoryController.getProductMovements
);

export const inventoryRoutes = router;
