/**
 * Talks to the backend. Every call is logged in the browser console (F12 → Console), so you can
 * match it with the backend's log.
 */

const API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:9045';

const SECRET_KEYS = ['password', 'token', 'secret'];

/** A failed call, with a message that can be shown to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const redact = (body: unknown): unknown =>
  body && typeof body === 'object' && !Array.isArray(body)
    ? Object.fromEntries(
        Object.entries(body).map(([k, v]) => [k, SECRET_KEYS.some((s) => k.toLowerCase().includes(s)) ? '***' : v]),
      )
    : body;

/** Turns the backend's error body into one readable sentence. */
function errorMessage(data: unknown, status: number): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    // Our own checks send {message}; FastAPI's input checks send {msg}.
    return detail
      .map((d: { message?: string; msg?: string; loc?: string[] }) => {
        if (d.message) return d.message;
        const field = d.loc?.[d.loc.length - 1];
        return field ? `${field}: ${d.msg}` : d.msg;
      })
      .join(' ');
  }
  return `Request failed (${status}).`;
}

let currentUserId: number | null = null;

/** Sent as X-User-Id on every call, so the backend uses this user's data. */
export function setApiUser(id: number | null) {
  currentUserId = id;
}

/** Sends a request; logs it and throws an ApiError if it fails. Callers log the success. */
async function send(method: string, path: string, body?: BodyInit, contentType?: string, logBody?: unknown) {
  const started = performance.now();
  console.info(`[api] → ${method} ${path}`, logBody ?? '');

  const headers: Record<string, string> = {};
  if (contentType) headers['Content-Type'] = contentType;
  if (currentUserId !== null) headers['X-User-Id'] = String(currentUserId);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body });
  } catch (err) {
    console.error(`[api] ✗ ${method} ${path} — server unreachable`, err);
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the backend running?`, 0);
  }

  const ms = Math.round(performance.now() - started);
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    console.warn(`[api] ← ${res.status} ${method} ${path} ${ms}ms`, data);
    throw new ApiError(errorMessage(data, res.status), res.status);
  }
  return { res, ms };
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { res, ms } = await send(
    method,
    path,
    body === undefined ? undefined : JSON.stringify(body),
    body === undefined ? undefined : 'application/json',
    body === undefined ? undefined : redact(body),
  );
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  console.info(`[api] ← ${res.status} ${method} ${path} ${ms}ms`, data);
  return data as T;
}

/** Uploads one file as the form field "file", plus any text fields. The browser sets the multipart Content-Type. */
export async function apiUpload<T>(path: string, file: File, fields: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  const { res, ms } = await send('POST', path, form, undefined, { file: `${file.name} (${file.size} bytes)`, ...fields });
  const data = await res.json();
  console.info(`[api] ← ${res.status} POST ${path} ${ms}ms`, data);
  return data as T;
}

/** Downloads a file (e.g. an uploaded invoice). */
export async function apiFile(path: string): Promise<Blob> {
  const { res, ms } = await send('GET', path);
  console.info(`[api] ← ${res.status} GET ${path} ${ms}ms (file)`);
  return res.blob();
}
