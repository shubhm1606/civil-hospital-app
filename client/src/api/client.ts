const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';

export class ApiClientError extends Error {
  statusCode: number;
  errors?: Record<string, string>;

  constructor(statusCode: number, message: string, errors?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken ?? readCookie('hospital_csrf_token');
}

export function getApiUrl(path: string): string {
  const cleanBase = API_BASE.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers ?? {});

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = getCsrfToken();
    if (token) {
      headers.set('X-CSRF-Token', token);
    }
  }

  const response = await fetch(getApiUrl(path), {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let errors: Record<string, string> | undefined;
    if (contentType.includes('application/json')) {
      const json = (await response.json()) as { message?: string; errors?: Record<string, string> };
      message = json.message ?? message;
      errors = json.errors;
    } else {
      const text = await response.text();
      if (text) message = text.slice(0, 200);
    }
    throw new ApiClientError(response.status, message, errors);
  }

  return (await response.json()) as T;
}

export async function downloadBlob(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(getApiUrl(path), {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    let message = `Download failed (${response.status})`;
    if (contentType.includes('application/json')) {
      const json = (await response.json()) as { message?: string; error?: string };
      message = json.message ?? json.error ?? message;
    }
    throw new ApiClientError(response.status, message);
  }

  const blob = await response.blob();
  const cd = response.headers.get('content-disposition') ?? '';
  const fnMatch = cd.match(/filename="?([^";]+)"?/i);
  const filename = fnMatch?.[1] ?? fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
