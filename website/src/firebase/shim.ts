// Replacement for '@arena/firebase-data' (aliased in vite.config.ts) – the UI files are untouched.
import { useCallback, useEffect, useRef, useState } from 'react';
import { HANDLERS } from './handlers';

export function action(name: string, _t?: string, _c?: unknown) { return { name }; }

const INDIA_PUBLIC_COPY = 'Discover Arena League community tournaments, game schedules and player updates. Check the event rules in the app before participating.';

function isPublicIndiaLanding(): boolean {
  // The public Firebase site is India-first. Keep public claims fail-closed.
  // Admin screens retain their full CMS view and can still edit the saved content.
  return typeof window !== 'undefined'
    && window.location.pathname === '/'
    && String(import.meta.env.VITE_ARENA_MARKET_COUNTRY || 'IN').toUpperCase() === 'IN';
}

function safePublicLandingResult(name: string, value: any): any {
  if (!isPublicIndiaLanding()) return value;
  const rows = Array.isArray(value) ? value : value == null ? [] : [value];

  switch (name) {
    case 'loadSiteSettings':
      return rows.map(row => ({
        ...row,
        hero_headline: 'Play. Compete. Grow.',
        hero_subtext: INDIA_PUBLIC_COPY,
        hero_primary_cta_label: 'Download APK',
        hero_primary_cta_url: '#download',
        hero_secondary_cta_label: 'Browse games',
        hero_secondary_cta_url: '#games',
        trust_enabled: false,
        featured_enabled: false,
        partner_enabled: false,
        comparison_enabled: false,
      }));
    // These values are not backed by independently verified public evidence
    // or by a legally reviewed live product in the current India deployment.
    case 'loadTrustBadges':
    case 'loadStatTiles':
    case 'loadFeaturedTournament':
    case 'loadPartnerProgram':
    case 'loadPartnerBenefits':
    case 'loadOtherPlatformsDrawbacks':
      return [];
    case 'loadTournamentCategories':
      // Do not publish legacy cash-entry/prize CMS data as if it were active.
      // A category can be restored only once its entry and reward model is
      // explicitly verified and the CMS record is rewritten for that model.
      return [];
    case 'loadRecommendedFeatures':
      return rows.filter(row => !/cash|withdraw|deposit|payout|commission|wallet|paid|prize money|earn money/i
        .test(String(row.label ?? row.title ?? '')));
    case 'loadFaqItems':
      return rows.filter(row => !/cash|withdraw|deposit|payout|commission|wallet|paid tournament|entry fee|payment|upi|prize money|real prizes/i
        .test(String(row.question ?? '') + ' ' + String(row.answer ?? '')));
    case 'loadContactInfo':
      return rows.map(row => ({
        ...row,
        // Remove template/demo contact fields; keep any configured support email.
        support_phone: /555|800|0000|placeholder/i.test(String(row.support_phone ?? '')) ? '' : row.support_phone,
        address_line: /austin|championship way|suite 400|78701|united states|\busa\b/i.test(String(row.address_line ?? '')) ? '' : row.address_line,
      }));
    default:
      return value;
  }
}

async function run(fn: () => { name: string }, params: any) {
  const { name } = fn();
  const h = HANDLERS[name];
  if (!h) throw new Error(`Action "${name}" is not implemented`);
  const result = await h(params ?? {});
  return safePublicLandingResult(name, result);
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
