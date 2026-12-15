// Drop-in replacement for the old Firebase data shim.
// The existing React screens and action files remain intact while actions are served by the PHP API.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HANDLERS, type Ctx } from './handlers';
import { apiRequest, arenaLogout, arenaMe, cacheArenaUser, clearArenaSession, getCachedArenaUser, hasArenaToken, type ArenaApiUser } from './phpApi';

type AppUser = {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
  createdAt: string;
  roles: string[];
  staffPermissions: string[];
  status: string;
  logout: () => Promise<void>;
} | null;

let current: AppUser = null;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

const mapUser = (user: ArenaApiUser): NonNullable<AppUser> => ({
  uid: String(user.id),
  email: (user.email || '').trim().toLowerCase(),
  name: user.username || (user.email || '').split('@')[0] || 'Player',
  emailVerified: Boolean(user.email_verified),
  createdAt: user.created_at || new Date().toISOString(),
  roles: user.roles || [user.role],
  staffPermissions: user.staff_permissions || [],
  status: user.status || 'active',
  logout: async () => {
    try { await arenaLogout(); }
    finally { current = null; ready = true; clearLoadCache(); emit(); }
  },
});

const setUser = (user: ArenaApiUser | null) => {
  current = user ? mapUser(user) : null;
  ready = true;
  clearLoadCache();
  emit();
};

export async function refreshAuthUser(): Promise<void> {
  if (!hasArenaToken()) { setUser(null); return; }
  try {
    const result = await arenaMe();
    setUser(result.user);
  } catch (error: any) {
    // Keep a cached session if the API is temporarily offline. A 401 clears the token in apiRequest.
    if (!hasArenaToken()) setUser(null);
    else if (!current) {
      const cached = getCachedArenaUser();
      if (cached) setUser(cached);
      else { ready = true; emit(); }
    }
    console.warn('Could not refresh Arena League session:', error);
  }
}

const cached = hasArenaToken() ? getCachedArenaUser() : null;
if (cached) {
  current = mapUser(cached);
  ready = true;
  void refreshAuthUser();
} else if (hasArenaToken()) {
  ready = false;
  void refreshAuthUser();
} else {
  ready = true;
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };
export const useUser = () => useSyncExternalStore(subscribe, () => current);
export const useAuthReady = () => useSyncExternalStore(subscribe, () => ready);

const ctx = (): Ctx => {
  if (!current) throw new Error('Not signed in');
  return {
    uid: current.uid,
    email: current.email,
    emailVerified: current.emailVerified,
    createdAt: current.createdAt,
    roles: current.roles,
    staffPermissions: current.staffPermissions,
    isAdmin: current.emailVerified && current.roles.some(role => role.toLowerCase() === 'admin'),
  };
};

async function run(fn: () => { name: string }, params: any) {
  const name = fn().name;
  const handler = HANDLERS[name];
  if (!handler) throw new Error('Action "' + name + '" is not available in this build.');
  if (!current) throw new Error('Not signed in');
  return handler(params ?? {}, ctx());
}

const LOAD_CACHE_TTL_MS = 5000;
const loadCache = new Map<string, { value: unknown; expiresAt: number }>();
const pendingLoads = new Map<string, Promise<unknown>>();
let loadCacheRevision = 0;
const clearLoadCache = () => { loadCacheRevision += 1; loadCache.clear(); pendingLoads.clear(); };
const loadKey = (name: string, params: unknown) => String(current?.uid || 'anonymous') + ':' + name + ':' + JSON.stringify(params ?? {});

async function runLoad(fn: () => { name: string }, params: any, force: boolean) {
  const name = fn().name;
  const key = loadKey(name, params);
  if (!force) {
    const cachedValue = loadCache.get(key);
    if (cachedValue && cachedValue.expiresAt > Date.now()) return cachedValue.value;
    if (cachedValue) loadCache.delete(key);
    const pending = pendingLoads.get(key);
    if (pending) return pending;
  }
  const revision = loadCacheRevision;
  let request: Promise<unknown>;
  request = run(fn, params).then(value => {
    if (revision === loadCacheRevision) loadCache.set(key, { value, expiresAt: Date.now() + LOAD_CACHE_TTL_MS });
    return value;
  }).finally(() => {
    if (pendingLoads.get(key) === request) pendingLoads.delete(key);
  });
  if (!force) pendingLoads.set(key, request);
  return request;
}

export function action(name: string, _type?: string, _config?: unknown) { return { name }; }

export function useLoadAction<T = any>(fn: () => { name: string }, initial: T, params?: any, opts?: { enabled?: boolean }) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(opts?.enabled !== false);
  const [error, setError] = useState<Error | null>(null);
  const key = JSON.stringify(params ?? {});
  const enabled = opts?.enabled !== false;
  const sequence = useRef(0);
  const paramsRef = useRef(params); paramsRef.current = params;

  const refresh = useCallback(async (force = true) => {
    if (!enabled) return;
    const requestId = ++sequence.current;
    const cacheKey = loadKey(fn().name, paramsRef.current);
    const cachedValue = !force ? loadCache.get(cacheKey) : undefined;
    if (cachedValue && cachedValue.expiresAt > Date.now()) {
      setData((cachedValue.value ?? initial) as T); setError(null); setLoading(false); return;
    }
    setLoading(true);
    try {
      const result = await runLoad(fn, paramsRef.current, force);
      if (requestId === sequence.current) { setData((result ?? initial) as T); setError(null); }
    } catch (e: any) {
      if (requestId === sequence.current) { console.error(fn().name, e); setError(e); }
    } finally {
      if (requestId === sequence.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, fn]);

  useEffect(() => { void refresh(false); }, [refresh]);
  return [data, loading, error, refresh] as [T, boolean, Error | null, (force?: boolean) => Promise<void>];
}

export function useMutateAction<A = any, R = any>(fn: () => { name: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const mutate = useCallback(async (params?: A): Promise<R> => {
    setLoading(true);
    try {
      const result = await run(fn, params);
      clearLoadCache(); setError(null);
      return result as R;
    } catch (e: any) { setError(e); throw e; }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
  return [mutate, loading, error] as [(params?: A) => Promise<R>, boolean, Error | null];
}
