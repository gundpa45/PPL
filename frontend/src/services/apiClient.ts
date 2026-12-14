import axios, { type AxiosError, type AxiosInstance } from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export interface ApiErrorDetail {
  path?: string;
  message: string;
}

export class ApiRequestError extends Error {
  statusCode?: number;
  code?: string;
  details?: ApiErrorDetail[];

  constructor(
    message: string,
    options?: {
      statusCode?: number;
      code?: string;
      details?: ApiErrorDetail[];
    },
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.statusCode = options?.statusCode;
    this.code = options?.code;
    this.details = options?.details;
  }
}

interface BackendErrorEnvelope {
  message?: string;
  error?: {
    code?: string;
    message?: string;
    details?: ApiErrorDetail[];
  };
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL ? `${API_BASE_URL}/api/v1` : '',
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token =
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('te_access_token')
      : null;
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<BackendErrorEnvelope>) => {
    const payload = error.response?.data;
    const detailSuffix =
      payload?.error?.details && payload.error.details.length > 0
        ? ` (${payload.error.details.map((d) => d.message).join('; ')})`
        : '';

    const baseMessage =
      payload?.error?.message ||
      payload?.message ||
      error.message ||
      'An unexpected network error occurred.';

    return Promise.reject(
      new ApiRequestError(`${baseMessage}${detailSuffix}`, {
        statusCode: error.response?.status,
        code: payload?.error?.code,
        details: payload?.error?.details,
      }),
    );
  },
);

export function isApiConfigured(): boolean {
  return Boolean(API_BASE_URL);
}

export function isCrossSiteApi(): boolean {
  if (!API_BASE_URL || typeof window === 'undefined') return false;
  try {
    const apiHost = new URL(API_BASE_URL).hostname;
    return apiHost !== window.location.hostname;
  } catch {
    return false;
  }
}
