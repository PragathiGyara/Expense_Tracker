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

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const started = performance.now();
  console.info(`[api] → ${method} ${path}`, body === undefined ? '' : redact(body));

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (currentUserId !== null) headers['X-User-Id'] = String(currentUserId);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    console.error(`[api] ✗ ${method} ${path} — server unreachable`, err);
    throw new ApiError(`Can't reach the server at ${API_URL}. Is the backend running?`, 0);
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  const ms = Math.round(performance.now() - started);
  if (!res.ok) {
    console.warn(`[api] ← ${res.status} ${method} ${path} ${ms}ms`, data);
    throw new ApiError(errorMessage(data, res.status), res.status);
  }
  console.info(`[api] ← ${res.status} ${method} ${path} ${ms}ms`, data);
  return data as T;
}
