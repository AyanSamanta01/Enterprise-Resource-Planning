import { ApiError } from '../utils/ApiError.js';

export function authorize(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(ApiError.unauthorized());
        }
        if (!allowedRoles.includes(req.user.role)) {
            return next(ApiError.forbidden(`Role ${req.user.role} is not permitted. Required: ${allowedRoles.join(', ')}`));
        }
        return next();
    };
}
