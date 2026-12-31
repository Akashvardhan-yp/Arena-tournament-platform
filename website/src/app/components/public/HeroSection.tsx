import { Button } from '@/components/ui/button';
import { Download, ShieldCheck } from 'lucide-react';
import type { SiteSettings } from '@/app/lib/types';

type HeroSectionProps = {
  settings: SiteSettings | null;
  downloadUrl?: string;
  downloadVersion?: string;
  downloadAvailable?: boolean;
};

function HeroSection({ settings, downloadUrl, downloadVersion, downloadAvailable = false }: HeroSectionProps) {
  const headline = settings?.hero_headline ?? 'The Most Trusted Tournament Platform';
  const subtext =
    settings?.hero_subtext ??
    'Discover community tournaments, published schedules and match updates. Create your Arena League account to participate in free-entry events.';
  const primaryLabel = settings?.hero_primary_cta_label ?? 'Download Now';
  const primaryUrl = downloadUrl ?? settings?.hero_primary_cta_url ?? '#download';
  const isFile = downloadAvailable && !primaryUrl.startsWith('#');
  const secondaryLabel = settings?.hero_secondary_cta_label ?? 'View Tournaments';
  const secondaryUrl = settings?.hero_secondary_cta_url ?? '#tournaments';

  return (
    <section id="download" className="relative overflow-hidden bg-gradient-to-b from-fuchsia-50 via-purple-50/60 to-white">
      <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand-gradient opacity-20 blur-3xl" />
      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 py-20 text-center sm:px-6 sm:py-28">
        <span className="mb-5 inline-flex items-center gap-1.5 rounded-full bg-fuchsia-100 px-3 py-1 text-xs font-semibold text-fuchsia-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          Free-entry community events
        </span>

        <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-neutral-900 sm:text-5xl md:text-6xl">
          {headline}
        </h1>

        <p className="mt-5 max-w-xl text-base text-neutral-500 sm:text-lg">{subtext}</p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {isFile ? (
            <Button asChild size="lg" className="gap-2 bg-brand-gradient px-6 text-white shadow-brand hover:opacity-90">
              <a href={primaryUrl} download="">
                <Download className="h-4 w-4" />
                {primaryLabel}
              </a>
            </Button>
          ) : (
            <Button size="lg" disabled className="gap-2 bg-brand-gradient px-6 text-white opacity-70 shadow-brand">
              <Download className="h-4 w-4" />
              APK release in preparation
            </Button>
          )}
          <Button asChild size="lg" variant="outline" className="gap-2 border-fuchsia-200 px-6 text-fuchsia-700 hover:bg-fuchsia-50">
            <a href={secondaryUrl}>{secondaryLabel}</a>
          </Button>
        </div>
        {isFile && (
          <p className="mt-3 text-xs text-neutral-400">
            Android APK{downloadVersion ? ` · ${downloadVersion}` : ''}. If prompted, allow installs from your browser.
          </p>
        )}
      </div>
    </section>
  );
}

export default HeroSection;
