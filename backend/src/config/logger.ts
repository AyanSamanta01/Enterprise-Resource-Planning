export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    const entry = {
      level: 'INFO',
      timestamp: new Date().toISOString(),
      message,
      ...(meta ? { meta } : {}),
    };
    console.log(JSON.stringify(entry));
  },
  warn(message: string, meta?: Record<string, unknown>) {
    const entry = {
      level: 'WARN',
      timestamp: new Date().toISOString(),
      message,
      ...(meta ? { meta } : {}),
    };
    console.warn(JSON.stringify(entry));
  },
  error(message: string, meta?: Record<string, unknown>) {
    const entry = {
      level: 'ERROR',
      timestamp: new Date().toISOString(),
      message,
      ...(meta ? { meta } : {}),
    };
    console.error(JSON.stringify(entry));
  },
};
