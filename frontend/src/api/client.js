import axios from 'axios';

function resolveApiBaseUrl() {
    const raw = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1')
        .trim()
        .replace(/\/+$/, '');
    return raw.endsWith('/api/v1') ? raw : `${raw}/api/v1`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export const TOKEN_STORAGE_KEY = 'erp_access_token';
export const REFRESH_STORAGE_KEY = 'erp_refresh_token';

export const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 60000,
    headers: {
        'Content-Type': 'application/json',
    },
});

apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

let refreshPromise = null;

apiClient.interceptors.response.use((response) => response, async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 &&
        !originalRequest?._retry &&
        !originalRequest?.url?.includes('/auth/login') &&
        !originalRequest?.url?.includes('/auth/refresh')) {
        originalRequest._retry = true;
        const refreshToken = localStorage.getItem(REFRESH_STORAGE_KEY);
        if (refreshToken) {
            try {
                if (!refreshPromise) {
                    refreshPromise = axios
                        .post(`${API_BASE_URL}/auth/refresh`, { refreshToken })
                        .then((res) => {
                        const { accessToken, refreshToken: nextRefresh } = res.data.data.tokens;
                        localStorage.setItem(TOKEN_STORAGE_KEY, accessToken);
                        localStorage.setItem(REFRESH_STORAGE_KEY, nextRefresh);
                        return accessToken;
                    })
                        .catch(() => {
                        localStorage.removeItem(TOKEN_STORAGE_KEY);
                        localStorage.removeItem(REFRESH_STORAGE_KEY);
                        return null;
                    })
                        .finally(() => {
                        refreshPromise = null;
                    });
                }
                const nextToken = await refreshPromise;
                if (nextToken) {
                    originalRequest.headers.Authorization = `Bearer ${nextToken}`;
                    return apiClient(originalRequest);
                }
            }
            catch {
                // Fall through to reject
            }
        }
    }
    return Promise.reject(error);
});

export function extractErrorMessage(err) {
    if (axios.isAxiosError(err)) {
        const msg = err.response?.data?.error?.message;
        if (typeof msg === 'string')
            return msg;
        if (err.message)
            return err.message;
    }
    return err instanceof Error ? err.message : 'Something went wrong';
}
