import { asyncHandler } from '../../utils/asyncHandler.js';
import { authService } from './auth.service.js';

export const authController = {
    register: asyncHandler(async (req, res) => {
        const result = await authService.register(req.body, req.headers['user-agent']);
        res.status(201).json({ success: true, data: result });
    }),

    verifyEmailPost: asyncHandler(async (req, res) => {
        const result = await authService.verifyEmail(req.body.token);
        res.json({ success: true, data: result });
    }),

    verifyEmailQuery: asyncHandler(async (req, res) => {
        const result = await authService.verifyEmail(String(req.query.token));
        res.json({ success: true, data: result });
    }),

    resendVerification: asyncHandler(async (req, res) => {
        const result = await authService.resendVerification(req.body.email);
        res.json({ success: true, data: result });
    }),

    login: asyncHandler(async (req, res) => {
        const result = await authService.login(req.body, req.headers['user-agent']);
        res.json({ success: true, data: result });
    }),

    refresh: asyncHandler(async (req, res) => {
        const result = await authService.refresh(req.body.refreshToken, req.headers['user-agent']);
        res.json({ success: true, data: result });
    }),

    me: asyncHandler(async (req, res) => {
        const profile = await authService.getProfile(req.user.id);
        res.json({ success: true, data: profile });
    }),

    updateMe: asyncHandler(async (req, res) => {
        const profile = await authService.updateProfile(req.user.id, req.body);
        res.json({ success: true, data: profile });
    }),

    deleteMe: asyncHandler(async (req, res) => {
        const result = await authService.deleteOwnAccount(req.user.id);
        res.json({ success: true, data: result });
    }),

    listUsers: asyncHandler(async (_req, res) => {
        const users = await authService.listUsers();
        res.json({ success: true, data: users });
    }),

    updateUserRole: asyncHandler(async (req, res) => {
        const updated = await authService.updateUserRole(String(req.params.id), req.user.id, req.body.role, req.body.isActive);
        res.json({ success: true, data: updated });
    }),

    approveUserApplication: asyncHandler(async (req, res) => {
        const result = await authService.approveUserApplication(String(req.params.id), req.user.id);
        res.json({ success: true, data: result });
    }),

    rejectUserApplication: asyncHandler(async (req, res) => {
        const result = await authService.rejectUserApplication(String(req.params.id), req.user.id);
        res.json({ success: true, data: result });
    }),

    reopenUserApplication: asyncHandler(async (req, res) => {
        const result = await authService.reopenUserApplication(String(req.params.id), req.user.id);
        res.json({ success: true, data: result });
    }),

    logout: asyncHandler(async (req, res) => {
        const result = await authService.logout(req.user.id);
        res.json({ success: true, data: result });
    }),

    changePassword: asyncHandler(async (req, res) => {
        const result = await authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword);
        res.json({ success: true, data: result });
    }),
};
