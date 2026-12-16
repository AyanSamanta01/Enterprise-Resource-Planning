export class ApiError extends Error {
    statusCode;
    code;
    details;

    constructor(statusCode, code, message, details) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.details = details;
        Object.setPrototypeOf(this, ApiError.prototype);
    }

    static badRequest(message, details) {
        return new ApiError(400, 'BAD_REQUEST', message, details);
    }

    static unauthorized(message = 'Authentication required') {
        return new ApiError(401, 'UNAUTHORIZED', message);
    }

    static forbidden(message = 'You do not have permission to perform this action') {
        return new ApiError(403, 'FORBIDDEN', message);
    }

    static notFound(message = 'Resource not found') {
        return new ApiError(404, 'NOT_FOUND', message);
    }

    static conflict(message, details) {
        return new ApiError(409, 'CONFLICT', message, details);
    }

    static internal(message = 'Internal server error', details) {
        return new ApiError(500, 'INTERNAL_ERROR', message, details);
    }
}
