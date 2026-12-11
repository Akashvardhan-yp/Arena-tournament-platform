// Drop-in replacement for '@arena/firebase-data' (see vite.config.ts alias).
// The original UI + the 291 action files stay untouched: each action file still calls
// action('name', ...). We only use the NAME and look up a Firebase implementation in handlers/.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './config';
import { HANDLERS, type Ctx } from './handlers';

export function action(name: string, _type?: string, _cfg?: unknown) {
  return { name };
}

// ---------------- user (Firebase Auth + custom-claim roles) ----------------
type AppUser = { uid: string; email: string; name: string; emailVerified: boolean; createdAt: string; roles: string[]; logout: () => Promise<void> } | null;
let current: AppUser = null;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

let authRevision = 0;
onAuthStateChanged(auth, async fb => {
  const revision = ++authRevision;
  ready = false;
  emit();
  if (!fb) { current = null; ready = true; return emit(); }

  // Use the cached/current token first. A forced refresh during app startup can leave
  // Android stuck on the loading screen when the device has a flaky connection.
  let roles: string[] = [];
  try {
    const token = await fb.getIdTokenResult();
    roles = (token.claims.roles as string[]) || [];
  } catch (error) {
    console.error('Could not read Firebase account roles; continuing as a normal player:', error);
  }
  if (revision !== authRevision) return;

  current = {
    uid: fb.uid,
    email: (fb.email || '').trim().toLowerCase(),
    name: fb.displayName || (fb.email || '').split('@')[0],
    emailVerified: fb.emailVerified,
    createdAt: fb.metadata.creationTime || fb.metadata.lastSignInTime || new Date().toISOString(),
    roles,
    logout: () => signOut(auth),
  };
  ready = true;
  emit();
});
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
export const useUser = () => useSyncExternalStore(subscribe, () => current);
export const useAuthReady = () => useSyncExternalStore(subscribe, () => ready);

const ctx = (): Ctx => ({ uid: current!.uid, email: current!.email, emailVerified: current!.emailVerified, createdAt: current!.createdAt, roles: current!.roles,
  isAdmin: current!.roles.some(r => ['admin', 'moderator'].includes(r.toLowerCase()))
    || (current!.email === 'akashvardhan2006@gmail.com' && current!.emailVerified) });

async function run(fn: () => { name: string }, params: any) {
  const { name } = fn();
  const h = HANDLERS[name];
  if (!h) throw new Error(`Action "${name}" has not been ported to Firebase yet`);
  if (!current) throw new Error('Not signed in');
  return h(params ?? {}, ctx());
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

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const my = ++seq.current;
    setLoading(true);
    try {
      const out = await run(fn, paramsRef.current);
      if (my === seq.current) { setData((out ?? initial) as T); setError(null); }
    } catch (e: any) {
      if (my === seq.current) { console.error(fn().name, e); setError(e); }
    } finally { if (my === seq.current) setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key, fn]);

  useEffect(() => { refresh(); }, [refresh]);
  return [data, loading, error, refresh] as [T, boolean, Error | null, () => Promise<void>];
}

export function useMutateAction<A = any, R = any>(fn: () => { name: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const mutate = useCallback(async (params?: A): Promise<R> => {
    setLoading(true);
    try { const r = await run(fn, params); setError(null); return r as R; }
    catch (e: any) { setError(e); throw e; }
    finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
  return [mutate, loading, error] as [(p?: A) => Promise<R>, boolean, Error | null];
}
