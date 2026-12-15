import { NextFunction, Request, Response } from 'express';
import { Role } from '../types/enums';
import { ApiError } from '../utils/ApiError';

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(ApiError.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          `Role ${req.user.role} is not permitted. Required: ${allowedRoles.join(', ')}`
        )
      );
    }
    return next();
  };
}
