import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { inventoryController } from './inventory.controller.js';
import { createMovementSchema, listMovementsSchema, productMovementsSchema, reservationSchema, } from './inventory.schema.js';

const router = Router();

router.get('/overview', authenticate, inventoryController.overview);
router.get('/movements', authenticate, validate(listMovementsSchema), inventoryController.listMovements);
router.post('/movements', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(createMovementSchema), inventoryController.recordMovement);
router.post('/reservations', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(reservationSchema), inventoryController.updateReservation);
router.get('/:productId/movements', authenticate, validate(productMovementsSchema), inventoryController.getProductMovements);

export const inventoryRoutes = router;
