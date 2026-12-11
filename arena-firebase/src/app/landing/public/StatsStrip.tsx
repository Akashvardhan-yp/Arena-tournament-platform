import type { StatTile } from '@/app/landing/types';

type StatsStripProps = {
  stats: StatTile[];
};

function StatsStrip({ stats }: StatsStripProps) {
  if (stats.length === 0) return null;

  return (
    <section className="bg-brand-gradient py-12">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 sm:px-6 md:grid-cols-4">
        {stats.map(stat => (
          <div key={stat.id} className="text-center text-white">
            <div className="text-3xl font-extrabold sm:text-4xl">{stat.value}</div>
            <div className="mt-1 text-sm text-white/85">{stat.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default StatsStrip;
