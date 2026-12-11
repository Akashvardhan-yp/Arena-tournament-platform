// Replacement for '@arena/firebase-data' (aliased in vite.config.ts) – the UI files are untouched.
import { useCallback, useEffect, useRef, useState } from 'react';
import { HANDLERS } from './handlers';

export function action(name: string, _t?: string, _c?: unknown) { return { name }; }

async function run(fn: () => { name: string }, params: any) {
  const { name } = fn();
  const h = HANDLERS[name];
  if (!h) throw new Error(`Action "${name}" is not implemented`);
  return h(params ?? {});
}

export function useLoadAction<T = any>(fn: () => { name: string }, initial: T, params?: any, opts?: { enabled?: boolean }) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(opts?.enabled !== false);
  const [error, setError] = useState<Error | null>(null);
  const key = JSON.stringify(params ?? {});
  const enabled = opts?.enabled !== false;
  const seq = useRef(0); const pr = useRef(params); pr.current = params;
  const refresh = useCallback(async () => {
    if (!enabled) return;
    const my = ++seq.current; setLoading(true);
    try { const out = await run(fn, pr.current); if (my === seq.current) { setData((out ?? initial) as T); setError(null); } }
    catch (e: any) { if (my === seq.current) { console.error(e); setError(e); } }
    finally { if (my === seq.current) setLoading(false); }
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
    catch (e: any) { setError(e); throw e; } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
  return [mutate, loading, error] as [(p?: A) => Promise<R>, boolean, Error | null];
}
