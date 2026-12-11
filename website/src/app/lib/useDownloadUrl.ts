import { useLoadAction } from '@arena/firebase-data';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import type { SiteSettings } from '@/app/lib/types';

// The CI workflow copies the exact APK built in that run into Firebase Hosting.
const HOSTED_APK_URL = '/downloads/ArenaLeague.apk';

/**
 * Download URL priority:
 * 1. A real URL deliberately configured in Admin → Content → Primary button URL.
 * 2. The APK file deployed alongside this website.
 *
 * The hosted file is refreshed in the same build that publishes the Android APK,
 * so the download button never depends on an app_versions record being seeded.
 */
export function useDownloadUrl(settings: SiteSettings | null) {
  const [rows] = useLoadAction<any[]>(loadLatestAppVersion, [], {});
  const configured = settings?.hero_primary_cta_url?.trim();
  const configuredFile = configured && !configured.startsWith('#') ? configured : undefined;
  const url = configuredFile || HOSTED_APK_URL;
  return {
    url,
    isFile: true,
    version: rows?.[0]?.version_label as string | undefined,
  };
}
