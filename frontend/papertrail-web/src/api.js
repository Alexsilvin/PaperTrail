const SESSION_KEY = 'papertrail-session';

/** Where the portal sends people who are signed out. Change it to '/signin' once the public page connects to accounts. */
export const SIGN_IN_PATH = '/app/signin';

export const API_BASE = import.meta.env.VITE_API_URL || '';

export async function api(path, { token, ...options } = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || `Request failed (${response.status}).`);
  return payload;
}

/** "Keep me signed in" uses localStorage; otherwise the session ends with the browser tab. */
export function getSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

export function saveSession(session, keep = localStorage.getItem(SESSION_KEY) !== null) {
  clearSession();
  (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(SESSION_KEY);
}
