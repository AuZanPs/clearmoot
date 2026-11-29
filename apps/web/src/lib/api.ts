/**
 * A thin fetch wrapper for the Worker's JSON API. Same origin in production;
 * Vite proxies /api to the Worker in development. Cookies carry the session.
 */
export class ApiRequestError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public issues?: unknown,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined || isForm ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : null;
  if (!res.ok) {
    const err = (data ?? {}) as { error?: string; message?: string; issues?: unknown };
    throw new ApiRequestError(
      res.status,
      err.error ?? `http_${res.status}`,
      err.message ?? messageFor(err.error, res.status),
      err.issues,
    );
  }
  return data as T;
}

function messageFor(code: string | undefined, status: number): string {
  switch (code) {
    case 'unauthorized':
      return 'Please sign in first.';
    case 'not_found':
      return 'Not found.';
    case 'invalid':
      return 'Some fields need fixing.';
    case 'plan_limit':
      return 'Your plan limit has been reached.';
    default:
      return status >= 500 ? 'The server is having trouble. Try again shortly.' : 'The request failed.';
  }
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
  upload: <T>(path: string, form: FormData) => request<T>('POST', path, form),
};

/** The field errors Zod reported, as `{ path: message }`. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiRequestError) || !Array.isArray(err.issues)) return {};
  const out: Record<string, string> = {};
  for (const issue of err.issues as { path?: (string | number)[]; message?: string }[]) {
    const key = (issue.path ?? []).join('.');
    if (key && !out[key]) out[key] = issue.message ?? 'Not valid.';
  }
  return out;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Terjadi kesalahan.';
}
