const API_ORIGIN = String(import.meta.env.VITE_ARENA_API_URL || 'https://api.arenaleague.in').replace(/\/+$/, '');
const API_BASE = API_ORIGIN.endsWith('/api/v1') ? API_ORIGIN : API_ORIGIN + '/api/v1';
const TOKEN_KEY = 'arena_league_api_token';

export type ArenaUser = { id: number; email: string; role: string; username?: string | null; email_verified?: boolean };
export type ArenaSession = { token: string; token_type: 'Bearer'; expires_in: number; user: ArenaUser };

export function hasArenaToken(): boolean {
  return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(TOKEN_KEY));
}

export function clearArenaToken(): void {
  if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(API_BASE + '/' + path.replace(/^\/+/, ''), { ...options, headers });
  const raw = await response.text();
  let body: any = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { message: raw || 'Unexpected server response' }; }
  if (!response.ok) {
    const message = body?.messages?.error || body?.message || body?.error || 'Request failed (' + response.status + ')';
    if (response.status === 401) clearArenaToken();
    throw new Error(String(message));
  }
  return body as T;
}

export async function arenaLogin(email: string, password: string): Promise<ArenaSession> {
  const session = await apiRequest<ArenaSession>('auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!session.token) throw new Error('The server did not return an access token.');
  localStorage.setItem(TOKEN_KEY, session.token);
  return session;
}

export async function arenaResetPassword(token: string, password: string): Promise<void> {
  await apiRequest('auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

export async function arenaVerifyEmail(token: string): Promise<void> {
  await apiRequest('auth/verify-email?token=' + encodeURIComponent(token), { method: 'GET' });
}

export async function arenaMe(): Promise<{ user: ArenaUser }> {
  return apiRequest('auth/me');
}

export async function arenaLogout(): Promise<void> {
  try { if (hasArenaToken()) await apiRequest('auth/logout', { method: 'POST' }); }
  finally { clearArenaToken(); }
}
