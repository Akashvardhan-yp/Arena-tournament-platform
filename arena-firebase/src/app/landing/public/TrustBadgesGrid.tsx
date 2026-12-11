import { getIcon } from '@/app/landing/icon-map';
import type { TrustBadge } from '@/app/landing/types';

type TrustBadgesGridProps = {
  badges: TrustBadge[];
};

function TrustBadgesGrid({ badges }: TrustBadgesGridProps) {
  if (badges.length === 0) return null;

  return (
    <section id="trust" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Safety you can count on</h2>
        <p className="mt-2 text-sm text-neutral-500">Built and trusted by thousands of competitive players.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
        {badges.map(badge => {
          const Icon = getIcon(badge.icon);
          return (
            <div
              key={badge.id}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-white px-4 py-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-white">
                <Icon className="h-5 w-5" />
              </div>
              <span className="text-sm font-medium text-neutral-800">{badge.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default TrustBadgesGrid;
