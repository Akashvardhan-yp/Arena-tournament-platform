/// <reference types="vite/client" />
declare module '@uibakery/data' {
  export function action(name: string, type?: string, config?: unknown): { name: string };
  export function useLoadAction<T = any>(fn: () => { name: string }, initial: T, params?: any, opts?: { enabled?: boolean }): [T, boolean, Error | null, () => Promise<void>];
  export function useMutateAction<A = any, R = any>(fn: () => { name: string }): [(params?: A) => Promise<R>, boolean, Error | null];
  export function useUser(): any;
}
