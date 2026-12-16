export const logger = {
    info(message, meta) {
        const entry = {
            level: 'INFO',
            timestamp: new Date().toISOString(),
            message,
            ...(meta ? { meta } : {}),
        };
        console.log(JSON.stringify(entry));
    },
    warn(message, meta) {
        const entry = {
            level: 'WARN',
            timestamp: new Date().toISOString(),
            message,
            ...(meta ? { meta } : {}),
        };
        console.warn(JSON.stringify(entry));
    },
    error(message, meta) {
        const entry = {
            level: 'ERROR',
            timestamp: new Date().toISOString(),
            message,
            ...(meta ? { meta } : {}),
        };
        console.error(JSON.stringify(entry));
    },
};
