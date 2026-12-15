import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { productsController } from './products.controller';
import {
  createProductSchema,
  listProductsSchema,
  productIdSchema,
  updateProductSchema,
} from './products.schema';

const router = Router();

router.get('/', authenticate, validate(listProductsSchema), productsController.list);
router.get('/:id', authenticate, validate(productIdSchema), productsController.getById);
router.post(
  '/',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(createProductSchema),
  productsController.create
);
router.patch(
  '/:id',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(updateProductSchema),
  productsController.update
);
router.delete(
  '/:id',
  authenticate,
  authorize(Role.ADMIN),
  validate(productIdSchema),
  productsController.remove
);

export const productsRoutes = router;
