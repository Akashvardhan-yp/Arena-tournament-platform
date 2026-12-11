import { useLoadAction } from '@arena/firebase-data';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

const DEFAULT_APK_URL =
  'https://github.com/Akashvardhan-yp/Arena-tournament-platform/releases/latest/download/ArenaLeague.apk';

/**
 * Download URL priority:
 *  1. a real URL entered in Admin → Content
 *  2. the newest published app_versions.download_url
 *  3. the latest APK attached to the project's GitHub Release
 *
 * APKs are intentionally stored in GitHub Releases, not Firebase Hosting:
 * Firebase Spark Hosting rejects executable APK files.
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = settings?.hero_primary_cta_url?.trim();
  const latest = rows?.[0]?.download_url?.trim() as string | undefined;
  const adminUrl = configured && !configured.startsWith('#') ? configured : undefined;
  const latestUrl = latest && !latest.startsWith('#') ? latest : undefined;
  const url = adminUrl || latestUrl || DEFAULT_APK_URL;
  const isFile = !url.startsWith('#');
  return { url, isFile, version: rows?.[0]?.version_label as string | undefined };
}
