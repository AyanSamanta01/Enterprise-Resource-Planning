import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { authorize } from '../../middleware/rbac.js';
import { validate } from '../../middleware/validate.js';
import { Role } from '../../constants/enums.js';
import { authController } from './auth.controller.js';
import { changePasswordSchema, deleteOwnAccountSchema, loginSchema, refreshSchema, registerSchema, resendVerificationSchema, updateProfileSchema, updateUserRoleSchema, userIdParamSchema, verifyEmailBodySchema, verifyEmailQuerySchema, } from './auth.schema.js';

const router = Router();

router.post('/register', authRateLimiter, validate(registerSchema), authController.register);
router.post('/verify-email', validate(verifyEmailBodySchema), authController.verifyEmailPost);
router.get('/verify-email', validate(verifyEmailQuerySchema), authController.verifyEmailQuery);
router.post('/resend-verification', authRateLimiter, validate(resendVerificationSchema), authController.resendVerification);
router.post('/login', authRateLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authRateLimiter, validate(refreshSchema), authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);
router.get('/me', authenticate, authController.me);
router.patch('/me', authenticate, validate(updateProfileSchema), authController.updateMe);
router.delete('/me', authenticate, validate(deleteOwnAccountSchema), authController.deleteMe);
router.get('/users', authenticate, authorize(Role.ADMIN), authController.listUsers);
router.post('/users/:id/approve', authenticate, authorize(Role.ADMIN), validate(userIdParamSchema), authController.approveUserApplication);
router.post('/users/:id/reject', authenticate, authorize(Role.ADMIN), validate(userIdParamSchema), authController.rejectUserApplication);
router.post('/users/:id/reopen', authenticate, authorize(Role.ADMIN), validate(userIdParamSchema), authController.reopenUserApplication);
router.patch('/users/:id/role', authenticate, authorize(Role.ADMIN), validate(updateUserRoleSchema), authController.updateUserRole);

export const authRoutes = router;
