import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { auditController } from './audit.controller.js';
import { exportAuditLogsSchema, listAuditLogsSchema } from './audit.schema.js';

const router = Router();

router.get('/', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(listAuditLogsSchema), auditController.list);
router.get('/export.csv', authenticate, authorize(Role.ADMIN, Role.MANAGER), validate(exportAuditLogsSchema), auditController.exportCsv);

export const auditRoutes = router;
