import { useLoadAction } from '@arena/firebase-data';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

/**
 * Where the Download button points, in priority order:
 *  1. a real URL typed in Admin → Content → "Primary button URL" (not '#...')
 *  2. the newest release published in the app's admin panel (app_versions.download_url)
 *  3. '#download' (scrolls to the hero)
 * Same-origin files (e.g. /downloads/arena-league.apk) start downloading immediately.
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = settings?.hero_primary_cta_url?.trim();
  const latest = rows?.[0]?.download_url as string | undefined;
  const url = configured && !configured.startsWith('#') ? configured : latest || configured || '#download';
  const isFile = !url.startsWith('#');
  return { url, isFile, version: rows?.[0]?.version_label as string | undefined };
}
