import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { authorize } from '../../middleware/rbac';
import { validate } from '../../middleware/validate';
import { Role } from '../../types/enums';
import { auditController } from './audit.controller';
import { listAuditLogsSchema } from './audit.schema';

const router = Router();

router.get(
  '/',
  authenticate,
  authorize(Role.ADMIN, Role.MANAGER),
  validate(listAuditLogsSchema),
  auditController.list
);

export const auditRoutes = router;
