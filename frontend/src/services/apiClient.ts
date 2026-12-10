import axios, { type AxiosError, type AxiosInstance } from 'axios';

/**
 * Base URL is supplied via VITE_API_BASE_URL in .env / deployment environment.
 * Auth token is read from existing ERP session storage when present.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export interface ApiError {
  message: string;
  statusCode?: number;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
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
  (error: AxiosError<{ message?: string }>) => {
    const normalizedError: ApiError = {
      message:
        error.response?.data?.message ||
        error.message ||
        'An unexpected network error occurred.',
      statusCode: error.response?.status,
    };
    return Promise.reject(normalizedError);
  },
);

export function isApiConfigured(): boolean {
  return Boolean(API_BASE_URL.trim());
}
