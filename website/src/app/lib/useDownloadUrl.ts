import { useLoadAction } from '@arena/firebase-data';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

function verifiedApkUrl(value?: string | null): string | undefined {
  const candidate = String(value || '').trim();
  if (!candidate || candidate.startsWith('#')) return undefined;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !/\.apk$/i.test(url.pathname)) return undefined;
    // The previous public release alias delivered a debug-signed APK.
    // Accept only a specific, explicitly versioned signed-release asset on GitHub.
    if (url.hostname.toLowerCase() === 'github.com' && /\/releases\//i.test(url.pathname)) {
      if (/\/latest\//i.test(url.pathname) || !/\/ArenaLeague-release\.apk$/i.test(url.pathname)) return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

/**
 * A download is exposed only when HTTPS APK URL is deliberately configured in
 * site CMS or in the published app-version catalogue. There is no automatic
 * fallback to a GitHub "latest" link because old releases may be debug builds.
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = verifiedApkUrl(settings?.hero_primary_cta_url);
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
