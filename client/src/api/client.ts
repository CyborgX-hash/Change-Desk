import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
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
