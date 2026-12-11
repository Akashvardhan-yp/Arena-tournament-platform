import { useLoadAction } from '@arena/firebase-data';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

// Stable public download URL: always points at the newest successful GitHub release.
const FALLBACK_APK_URL =
  'https://github.com/Akashvardhan-yp/Arena-tournament-platform/releases/latest/download/ArenaLeague.apk';

/**
 * Download URL priority:
 * 1. A real URL configured in Admin → Content → Primary button URL.
 * 2. The newest published app_versions.download_url.
 * 3. The latest GitHub release APK (so a fresh site works before admin seeding).
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = settings?.hero_primary_cta_url?.trim();
  const latest = rows?.[0]?.download_url as string | undefined;
  const configuredFile = configured && !configured.startsWith('#') ? configured : undefined;
  const latestFile = latest && !latest.startsWith('#') ? latest : undefined;
  const url = configuredFile || latestFile || FALLBACK_APK_URL;
  return {
    url,
    isFile: true,
    version: rows?.[0]?.version_label as string | undefined,
  };
}
