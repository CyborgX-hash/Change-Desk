import axios from 'axios';

function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '/api';
  if (trimmed === '/api' || trimmed.endsWith('/api')) return trimmed;
  return `${trimmed}/api`;
}

const baseURL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export function resolveApiUrl(pathWithApiPrefix: string): string {
  if (/^https?:\/\//i.test(pathWithApiPrefix)) return pathWithApiPrefix;
  if (baseURL.startsWith('http')) {
    const origin = baseURL.replace(/\/api$/, '');
    return `${origin}${pathWithApiPrefix}`;
  }
  return pathWithApiPrefix;
}

const AUTH_TOKEN_KEY = 'cd_auth_token';

export function setAuthToken(token: string | null) {
  if (token) {
    sessionStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: { message?: string; details?: Array<{ message: string }> } } | undefined;
    if (data?.error?.details && data.error.details.length > 0) {
      return `${data.error.message || 'Validation failed'}: ${data.error.details.map((d) => d.message).join(', ')}`;
    }
    if (data?.error?.message) {
      return data.error.message;
    }
    if (err.message) {
      return err.message;
    }
  }
  if (err instanceof Error) {
    return err.message;
  }
  return fallback;
}

export function getDownloadUrl(documentId: string, versionId: string): string {
  return `${baseURL}/documents/${documentId}/versions/${versionId}/download`;
}
