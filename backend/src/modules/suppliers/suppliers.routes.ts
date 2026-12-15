import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { suppliersController } from './suppliers.controller';
import {
  createSupplierSchema,
  supplierIdSchema,
  updateSupplierSchema,
} from './suppliers.schema';

const router = Router();

router.get('/', authenticate, suppliersController.list);
router.get('/:id', authenticate, validate(supplierIdSchema), suppliersController.getById);
router.post(
  '/',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(createSupplierSchema),
  suppliersController.create
);
router.patch(
  '/:id',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(updateSupplierSchema),
  suppliersController.update
);
router.delete(
  '/:id',
  authenticate,
  authorize(Role.ADMIN),
  validate(supplierIdSchema),
  suppliersController.remove
);

export const suppliersRoutes = router;
