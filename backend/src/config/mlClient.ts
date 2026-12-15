import { env } from './env';
import { logger } from './logger';

export interface MlPricePoint {
  recorded_at: string;
  price: number;
  supplier_id?: string | null;
}

export interface MlInventoryContext {
  available_qty: number;
  reorder_level: number;
  supplier_count: number;
}

export interface MlTrainProductInput {
  product_id: string;
  product_name?: string;
  series: MlPricePoint[];
  inventory_context?: MlInventoryContext;
}

export interface MlModelMetrics {
  mae: number;
  rmse: number;
  mape: number;
  directional_accuracy: number;
  baseline_mape?: number;
  sample_count: number;
}

export interface MlTrainProductResult {
  product_id: string;
  status: 'TRAINED' | 'FALLBACK';
  model_name: string;
  model_version: string;
  metrics: MlModelMetrics;
  message?: string;
}

export interface MlTrainResponse {
  status: string;
  results: MlTrainProductResult[];
}

export interface MlForecastPoint {
  target_date: string;
  predicted_price: number;
  lower_bound: number;
  upper_bound: number;
}

export interface MlPredictResponse {
  product_id: string;
  horizon_days: number;
  model_name: string;
  model_version: string;
  metrics: MlModelMetrics;
  current_price: number;
  predicted_end_price: number;
  predicted_mean_price: number;
  recommendation: 'BUY_NOW' | 'WAIT' | 'HOLD';
  recommendation_reason: string;
  forecasts: MlForecastPoint[];
}

const MAX_RETRIES = 2;

class NonRetryableMlError extends Error {}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = env.ML_SERVICE_TIMEOUT_MS
): Promise<T> {
  const url = `${env.ML_SERVICE_URL.replace(/\/$/, '')}${path}`;
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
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

      return (await response.json()) as T;
    } catch (error) {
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
  async health(): Promise<{ status: string; artifacts_count?: number }> {
    return fetchWithRetry<{ status: string; artifacts_count?: number }>(
      '/health',
      { method: 'GET' },
      3000
    );
  },

  async train(products: MlTrainProductInput[]): Promise<MlTrainResponse> {
    return fetchWithRetry<MlTrainResponse>(
      '/train',
      {
        method: 'POST',
        body: JSON.stringify({ products }),
      },
      Math.max(env.ML_SERVICE_TIMEOUT_MS, 45000)
    );
  },

  async predict(payload: {
    product_id: string;
    horizon_days: number;
    series: MlPricePoint[];
    inventory_context?: MlInventoryContext;
  }): Promise<MlPredictResponse> {
    return fetchWithRetry<MlPredictResponse>('/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
