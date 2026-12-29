// Cliente HTTP da API MEAL — usa cookie de sessao HttpOnly e X-CSRF-Token.
// Sem fallback silencioso em localStorage ou arrays estaticos.

let csrfToken = '';

export function setCsrfToken(token: string) {
  csrfToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function ensurePreLoginCsrf(): Promise<string> {
  const res = await fetch('/api/auth/csrf', { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.csrf_token) {
    throw new ApiError('Não foi possível inicializar a proteção de sessão.', res.status);
  }
  csrfToken = data.csrf_token;
  return csrfToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  const res = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && data.error) || `Erro HTTP ${res.status} ao comunicar com o servidor.`;
    throw new ApiError(msg, res.status);
  }
  return data as T;
}
