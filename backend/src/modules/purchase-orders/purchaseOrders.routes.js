import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { purchaseOrdersController } from './purchaseOrders.controller.js';
import {
    createPurchaseOrderSchema,
    listPurchaseOrdersSchema,
    purchaseOrderIdParamSchema,
} from './purchaseOrders.schema.js';

const router = Router();

router.get('/', authenticate, validate(listPurchaseOrdersSchema), purchaseOrdersController.list);
router.post('/', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(createPurchaseOrderSchema), purchaseOrdersController.create);
router.post('/:id/approve', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(purchaseOrderIdParamSchema), purchaseOrdersController.approve);
router.post('/:id/receive', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(purchaseOrderIdParamSchema), purchaseOrdersController.receive);
router.post('/:id/cancel', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(purchaseOrderIdParamSchema), purchaseOrdersController.cancel);

export const purchaseOrdersRoutes = router;
