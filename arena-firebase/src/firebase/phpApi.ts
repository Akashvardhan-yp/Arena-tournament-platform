const API_ORIGIN = String(import.meta.env.VITE_ARENA_API_URL || 'https://api.arenaleague.in').replace(/\/+$/, '');
const API_BASE = API_ORIGIN.endsWith('/api/v1') ? API_ORIGIN : API_ORIGIN + '/api/v1';
const TOKEN_KEY = 'arena_league_api_token';
const USER_KEY = 'arena_league_api_user';

export type ArenaApiUser = {
  id: number;
  email: string;
  role: 'player' | 'staff' | 'admin' | string;
  roles?: string[];
  staff_permissions?: string[];
  username?: string | null;
  email_verified?: boolean;
  created_at?: string;
  status?: string;
};

export type ArenaApiSession = {
  token: string;
  token_type: 'Bearer';
  expires_in: number;
  user: ArenaApiUser;
};

export function hasArenaToken(): boolean {
  return typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(TOKEN_KEY));
}

export function getCachedArenaUser(): ArenaApiUser | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) as ArenaApiUser : null;
  } catch { return null; }
}

export function cacheArenaUser(user: ArenaApiUser): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearArenaSession(): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
}

export async function apiRequest<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
  if (token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(API_BASE + '/' + path.replace(/^\/+/, ''), { ...options, headers });
  const raw = await response.text();
  let body: any = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { message: raw || 'Unexpected server response' }; }
  if (!response.ok) {
    const message = body?.messages?.error || body?.message || body?.error || 'Request failed (' + response.status + ')';
    if (response.status === 401) clearArenaSession();
    throw new Error(String(message));
  }
  return body as T;
}

export async function uploadArenaMediaImage(file: File | Blob, fileName?: string): Promise<{ success: boolean; key: string; url: string; content_type: string; size_bytes: number; width: number; height: number }> {
  if (!(file instanceof Blob)) throw new Error('Choose an image file first.');
  const form = new FormData();
  const name = fileName || (file instanceof File ? file.name : 'upload-image');
  form.append('file', file, name);
  return apiRequest('media/images', { method: 'POST', body: form });
}

export async function arenaLogin(email: string, password: string): Promise<ArenaApiSession> {
  const session = await apiRequest<ArenaApiSession>('auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  if (!session.token) throw new Error('The server did not return an access token.');
  localStorage.setItem(TOKEN_KEY, session.token);
  cacheArenaUser(session.user);
  return session;
}

export async function arenaRegister(email: string, password: string, username: string): Promise<any> {
  return apiRequest('auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password, username: username.trim() }),
  });
}

export async function arenaGoogleLogin(idToken: string): Promise<ArenaApiSession> {
  const session = await apiRequest<ArenaApiSession>('auth/google', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken }),
  });
  if (!session.token) throw new Error('Google sign-in did not return an access token.');
  localStorage.setItem(TOKEN_KEY, session.token);
  cacheArenaUser(session.user);
  return session;
}

export async function arenaMe(): Promise<{ user: ArenaApiUser }> {
  const result = await apiRequest<{ user: ArenaApiUser }>('auth/me');
  cacheArenaUser(result.user);
  return result;
}

export async function arenaLogout(): Promise<void> {
  try { if (hasArenaToken()) await apiRequest('auth/logout', { method: 'POST' }); }
  finally { clearArenaSession(); }
}

export async function arenaForgotPassword(email: string): Promise<void> {
  await apiRequest('auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: email.trim().toLowerCase() }) });
}
