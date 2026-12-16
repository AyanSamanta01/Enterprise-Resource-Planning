import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { suppliersController } from './suppliers.controller.js';
import { createSupplierSchema, supplierIdSchema, updateSupplierSchema, } from './suppliers.schema.js';

const router = Router();

router.get('/', authenticate, suppliersController.list);
router.get('/:id', authenticate, validate(supplierIdSchema), suppliersController.getById);
router.post('/', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(createSupplierSchema), suppliersController.create);
router.patch('/:id', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(updateSupplierSchema), suppliersController.update);
router.delete('/:id', authenticate, authorize(Role.ADMIN), validate(supplierIdSchema), suppliersController.remove);

export const suppliersRoutes = router;
