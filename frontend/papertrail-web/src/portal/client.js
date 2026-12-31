import { ApiError, refreshSession, tokenStore } from '../api.js';

/** Requests from the portal, including file uploads. The session itself belongs to src/api.js and src/auth.jsx. */
export async function apiFetch(path, options = {}) {
  const token = tokenStore.get();
  let response = await send(path, options, token);
  if (response.status === 401 && await renew(token)) response = await send(path, options, tokenStore.get());
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new ApiError(response.status, error?.code || 'ERROR', error?.message || `Request failed (${response.status}).`);
  }
  return response;
}

export async function api(path, options) {
  const response = await apiFetch(path, options);
  return response.status === 204 ? null : response.json();
}

async function send(path, options, token) {
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  try {
    return await fetch(path, { ...options, headers });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
}

/**
 * A refresh token works once, and using it twice ends the session. Portal tabs refresh on a timer, so they
 * take turns, and a tab that finds a newer access token uses that instead.
 */
function renew(expired) {
  const run = async () => {
    const current = tokenStore.get();
    return Boolean(current) && (current !== expired || refreshSession());
  };
  return navigator.locks ? navigator.locks.request('papertrail-refresh', run) : run();
}
