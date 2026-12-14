// Drop-in replacement for '@arena/firebase-data' (see vite.config.ts alias).
// The original UI + the 291 action files stay untouched: each action file still calls
// action('name', ...). We only use the NAME and look up a Firebase implementation in handlers/.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from './config';
import { HANDLERS, type Ctx } from './handlers';

export function action(name: string, _type?: string, _cfg?: unknown) {
  return { name };
}

// ---------------- user (Firebase Auth + custom-claim roles) ----------------
type AppUser = { uid: string; email: string; name: string; emailVerified: boolean; createdAt: string; roles: string[]; staffPermissions: string[]; logout: () => Promise<void> } | null;
let current: AppUser = null;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

// Short-lived, account-scoped cache prevents repeated screen mounts from issuing
// identical Firestore reads. Mutations and account changes invalidate it immediately.
const LOAD_CACHE_TTL_MS = 5_000;
const loadCache = new Map<string, { value: unknown; expiresAt: number }>();
const pendingLoads = new Map<string, Promise<unknown>>();
let loadCacheRevision = 0;
const clearLoadCache = () => {
  loadCacheRevision += 1;
  loadCache.clear();
  pendingLoads.clear();
};
const loadKey = (name: string, params: unknown) =>
  `${current?.uid ?? 'anonymous'}:${name}:${JSON.stringify(params ?? {})}`;

let authRevision = 0;
onAuthStateChanged(auth, async fb => {
  const revision = ++authRevision;
  clearLoadCache();
  ready = false;
  emit();
  if (!fb) { current = null; ready = true; return emit(); }

  // Publish the authenticated player immediately. Do not make the first signed-in
  // screen wait for Firestore staff reads or a network token refresh: on slower Android
  // devices that delay looked like the app had closed after a successful sign-in.
  const baseUser = {
    uid: fb.uid,
    email: (fb.email || '').trim().toLowerCase(),
    name: fb.displayName || (fb.email || '').split('@')[0],
    emailVerified: fb.emailVerified,
    createdAt: fb.metadata.creationTime || fb.metadata.lastSignInTime || new Date().toISOString(),
    roles: [] as string[],
    staffPermissions: [] as string[],
    logout: () => signOut(auth),
  };
  if (revision !== authRevision) return;
  current = baseUser;
  ready = true;
  emit();

  // Load privileged claims and staff permissions in the background. A failed or
  // offline read must never sign the player out or prevent the normal app from opening.
  const [tokenResult, staffResult] = await Promise.allSettled([
    fb.getIdTokenResult(),
    getDoc(doc(db, 'staff_members', fb.uid)),
  ]);
  if (revision !== authRevision || auth.currentUser?.uid !== fb.uid) return;
  const roles = tokenResult.status === 'fulfilled'
    ? ((tokenResult.value.claims.roles as string[]) || [])
    : [];
  const staffData = staffResult.status === 'fulfilled' && staffResult.value.exists()
    ? staffResult.value.data()
    : null;
  const staffPermissions = fb.emailVerified && staffData?.active !== false && Array.isArray(staffData?.permissions)
    ? staffData.permissions.filter((value): value is string => typeof value === 'string')
    : [];
  current = { ...baseUser, roles, staffPermissions };
  emit();
  if (tokenResult.status === 'rejected') console.warn('Could not read Firebase account roles; continuing as a normal player:', tokenResult.reason);
  if (staffResult.status === 'rejected') console.warn('Could not load staff permissions; continuing without staff access:', staffResult.reason);
});
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useUser = () => useSyncExternalStore(subscribe, () => current);
export const useAuthReady = () => useSyncExternalStore(subscribe, () => ready);

const ctx = (): Ctx => ({ uid: current!.uid, email: current!.email, emailVerified: current!.emailVerified, createdAt: current!.createdAt, roles: current!.roles, staffPermissions: current!.staffPermissions,
  isAdmin: (current!.emailVerified && current!.roles.some(r => ['admin', 'moderator'].includes(r.toLowerCase())))
    || (current!.email === 'akashvardhan2006@gmail.com' && current!.emailVerified) });

async function run(fn: () => { name: string }, params: any) {
  const { name } = fn();
  const h = HANDLERS[name];
  if (!h) throw new Error(`Action "${name}" has not been ported to Firebase yet`);
  if (!current) throw new Error('Not signed in');
  return h(params ?? {}, ctx());
}

async function runLoad(fn: () => { name: string }, params: any, force: boolean) {
  const name = fn().name;
  const key = loadKey(name, params);
  if (!force) {
    const cached = loadCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (cached) loadCache.delete(key);
    const pending = pendingLoads.get(key);
    if (pending) return pending;
  }

  const revision = loadCacheRevision;
  let request: Promise<unknown>;
  request = run(fn, params).then(value => {
    if (revision === loadCacheRevision) {
      loadCache.set(key, { value, expiresAt: Date.now() + LOAD_CACHE_TTL_MS });
    }
    return value;
  }).finally(() => {
    if (pendingLoads.get(key) === request) pendingLoads.delete(key);
  });
  if (!force) pendingLoads.set(key, request);
  return request;
}

// ---------------- hooks (same signatures the UI already uses) ----------------
export function useLoadAction<T = any>(fn: () => { name: string }, initial: T, params?: any, opts?: { enabled?: boolean }) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(opts?.enabled !== false);
  const [error, setError] = useState<Error | null>(null);
  const key = JSON.stringify(params ?? {});
  const enabled = opts?.enabled !== false;
  const seq = useRef(0);
  const paramsRef = useRef(params); paramsRef.current = params;

  const refresh = useCallback(async (force = true) => {
    if (!enabled) return;
    const my = ++seq.current;
    const cacheKey = loadKey(fn().name, paramsRef.current);
    const cached = !force ? loadCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      setData((cached.value ?? initial) as T);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const out = await runLoad(fn, paramsRef.current, force);
      if (my === seq.current) { setData((out ?? initial) as T); setError(null); }
    } catch (e: any) {
      if (my === seq.current) { console.error(fn().name, e); setError(e); }
    } finally { if (my === seq.current) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, fn]);

  // Initial navigation may reuse a very recent request; an explicit refresh stays fresh.
  useEffect(() => { void refresh(false); }, [refresh]);
  return [data, loading, error, refresh] as [T, boolean, Error | null, (force?: boolean) => Promise<void>];
}

export function useMutateAction<A = any, R = any>(fn: () => { name: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const mutate = useCallback(async (params?: A): Promise<R> => {
    setLoading(true);
    try {
      const r = await run(fn, params);
      clearLoadCache();
      setError(null);
      return r as R;
    }
    catch (e: any) { setError(e); throw e; }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
  return [mutate, loading, error] as [(p?: A) => Promise<R>, boolean, Error | null];
}
