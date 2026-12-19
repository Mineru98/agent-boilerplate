export const API_ENDPOINTS = {
  auth: (import.meta.env.VITE_AUTH_API_URL || 'http://localhost:8080').replace(/\/+$/, ''),
  backend: (import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:3001').replace(/\/+$/, ''),
} as const;

export async function parseJsonResponse<T>(res: Response): Promise<T> {
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = payload.error as { message?: string } | undefined;
    const message =
      errObj?.message ||
      (typeof payload.message === 'string' ? payload.message : undefined) ||
      (typeof payload.detail === 'string' ? payload.detail : undefined) ||
      `요청 실패 (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export async function requestJson<T>(
  url: string,
  options?: {
    method?: string;
    token?: string;
    body?: unknown;
  },
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options?.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    method: options?.method ?? 'GET',
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  return parseJsonResponse<T>(res);
}
