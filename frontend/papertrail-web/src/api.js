// Thin client for the PaperTrail API gateway (see backend/contracts/openapi/openapi.yaml).
// Paths are same-origin: the Vite dev server and the nginx image both proxy /v1 to the gateway.

const TOKEN_KEY = 'papertrail.token';
const REFRESH_KEY = 'papertrail.refresh';

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  getRefresh: () => {
    try { return localStorage.getItem(REFRESH_KEY); } catch { return null; }
  },
  set: (token, refreshToken) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    } catch { /* storage unavailable */ }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch { /* storage unavailable */ }
  },
};

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function send(method, path, body) {
  const headers = { Accept: 'application/json' };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data.error?.code || 'ERROR', data.error?.message || 'Something went wrong. Please try again.');
  }
  return data;
}

// Several calls can hit an expired access token together; they share one refresh.
let refreshing = null;
export function refreshSession() {
  const refreshToken = tokenStore.getRefresh();
  if (!refreshToken) return Promise.resolve(false);
  refreshing ||= send('POST', '/v1/auth/refresh', { refreshToken })
    .then((r) => { tokenStore.set(r.token, r.refreshToken); return true; })
    .catch(() => { tokenStore.clear(); return false; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function request(method, path, body) {
  try {
    return await send(method, path, body);
  } catch (error) {
    // An expired access token on a protected call: refresh once, then retry.
    if (error.status === 401 && tokenStore.get() && !path.startsWith('/v1/auth/') && await refreshSession()) {
      return send(method, path, body);
    }
    throw error;
  }
}

export const api = {
  register: (payload) => request('POST', '/v1/auth/register', payload),
  verifyEmail: (email, code) => request('POST', '/v1/auth/verify-email', { email, code }),
  resendCode: (email) => request('POST', '/v1/auth/resend-code', { email }),
  login: (email, password) => request('POST', '/v1/auth/login', { email, password }),
  logout: (refreshToken) => request('POST', '/v1/auth/logout', { refreshToken }),
  forgotPassword: (email) => request('POST', '/v1/auth/forgot-password', { email }),
  resetPassword: (email, code, newPassword) => request('POST', '/v1/auth/reset-password', { email, code, newPassword }),
  me: () => request('GET', '/v1/me'),
  services: () => request('GET', '/v1/services'),
  offices: (serviceCode) => request('GET', `/v1/offices${serviceCode ? `?serviceCode=${encodeURIComponent(serviceCode)}` : ''}`),
  requests: () => request('GET', '/v1/requests'),
};
