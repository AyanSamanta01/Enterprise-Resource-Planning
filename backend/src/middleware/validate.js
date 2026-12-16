import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

export function validate(schema) {
    return (req, _res, next) => {
        try {
            const parsed = schema.parse({
                body: req.body,
                params: req.params,
                query: req.query,
            });
            if (parsed.body !== undefined)
                req.body = parsed.body;
            if (parsed.params !== undefined)
                req.params = parsed.params;
            if (parsed.query !== undefined)
                req.query = parsed.query;
            next();
        }
        catch (err) {
            if (err instanceof ZodError) {
                return next(new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed', err.flatten()));
            }
            return next(err);
        }
    };
}
