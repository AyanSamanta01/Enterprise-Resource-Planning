import { env } from './env.js';
import { logger } from './logger.js';

const MAX_RETRIES = 2;

class NonRetryableMlError extends Error {
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(path, options = {}, timeoutMs = env.ML_SERVICE_TIMEOUT_MS) {
    const url = `${env.ML_SERVICE_URL.replace(/\/$/, '')}${path}`;
    let lastError;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
        try {
            const response = await fetch(url, {
                ...options,
                headers: {
                    'Content-Type': 'application/json',
                    ...(env.ML_SERVICE_API_KEY ? { 'X-Internal-API-Key': env.ML_SERVICE_API_KEY } : {}),
                    ...(options.headers ?? {}),
                },
                signal: AbortSignal.timeout(timeoutMs),
            });

            if (!response.ok) {
                const text = await response.text().catch(() => '');
                const msg = `ML service HTTP ${response.status}: ${text}`;
                if (response.status >= 500) {
                    throw new Error(msg);
                }
                throw new NonRetryableMlError(msg);
            }

            return (await response.json());
        }
        catch (error) {
            if (error instanceof NonRetryableMlError) {
                throw error;
            }
            lastError = error;
            if (attempt < MAX_RETRIES) {
                logger.warn('Retrying ML service request', {
                    path,
                    attempt: attempt + 1,
                    error: error instanceof Error ? error.message : String(error),
                });
                await sleep(300 * 2 ** attempt);
                continue;
            }
        }
    }

    throw lastError;
}

export const mlClient = {
    async health() {
        return fetchWithRetry('/health', { method: 'GET' }, 3000);
    },

    async train(products) {
        return fetchWithRetry('/train', {
            method: 'POST',
            body: JSON.stringify({ products }),
        }, Math.max(env.ML_SERVICE_TIMEOUT_MS, 45000));
    },

    async predict(payload) {
        return fetchWithRetry('/predict', {
            method: 'POST',
            body: JSON.stringify(payload),
        });
    },
};
