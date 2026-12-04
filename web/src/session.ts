import { api } from './api';

/** The logged-in user, as returned by the backend. `userId` is what they typed; `id` is the database id. */
export type User = { id: number; userId: string };

const KEY = 'expense-tracker:session:v1';

/** Remembers who is logged in, so a page reload doesn't log them out. */
export function loadSession(): User | null {
  try {
    const user = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    return typeof user?.id === 'number' && typeof user?.userId === 'string' ? user : null;
  } catch {
    return null;
  }
}

export function saveSession(user: User | null) {
  if (user) window.localStorage.setItem(KEY, JSON.stringify(user));
  else window.localStorage.removeItem(KEY);
}

export const logIn = (userId: string, password: string) => api<User>('POST', '/auth/login', { userId, password });

export const signUp = (userId: string, password: string) => api<User>('POST', '/auth/signup', { userId, password });
