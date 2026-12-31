import { useLoadAction } from '@arena/firebase-data';
import { useMemo } from 'react';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

function verifiedApkUrl(value?: string | null): string | undefined {
  const candidate = String(value || '').trim();
  if (!candidate || candidate.startsWith('#')) return undefined;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !/\.apk$/i.test(url.pathname)) return undefined;
    if (url.hostname.toLowerCase() === 'github.com') {
      // The old ArenaLeague.apk asset was published from a debug build.
      // Accept only an explicitly tagged signed-release asset.
      if (/\/releases\/latest\/download\//i.test(url.pathname)
        || !/\/ArenaLeague-release\.apk$/i.test(url.pathname)) return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

/**
 * A public download is exposed only when an HTTPS APK has been deliberately
 * configured in site CMS or published in the backend app-version catalogue.
 * Never fall back to GitHub's "latest" release: historical releases may contain
 * debug-signed QA builds and are not suitable as public app updates.
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = useMemo(() => verifiedApkUrl(settings?.hero_primary_cta_url), [settings?.hero_primary_cta_url]);
  const latestRow = Array.isArray(rows) ? rows[0] : undefined;
  const latestUrl = verifiedApkUrl(latestRow?.download_url);
  const url = configured || latestUrl;
  return {
    url: url || '#download',
    isFile: Boolean(url),
    available: Boolean(url),
    version: latestRow?.version_label as string | undefined,
  };
}
