import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UserModel } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw ApiError.unauthorized('Missing or invalid Authorization header');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        throw ApiError.unauthorized('Access token is required');
    }

    let payload;
    try {
        payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    }
    catch {
        throw ApiError.unauthorized('Invalid or expired access token');
    }

    if (payload.type !== 'access' || !payload.sub) {
        throw ApiError.unauthorized('Invalid token type');
    }

    const user = await UserModel.findById(payload.sub)
        .select('email name role isActive')
        .lean();

    if (!user || !user.isActive) {
        throw ApiError.unauthorized('User account is inactive or no longer exists');
    }

    req.user = {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
    };

    next();
});
