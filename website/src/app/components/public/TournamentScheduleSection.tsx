import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getIcon } from '@/app/lib/icon-map';
import { Calendar, Coins, Ticket, Trophy } from 'lucide-react';
import type { TournamentCategory } from '@/app/lib/types';

type TournamentScheduleSectionProps = {
  categories: TournamentCategory[];
};

function TournamentScheduleSection({ categories }: TournamentScheduleSectionProps) {
  return (
    <section id="tournaments" className="mx-auto min-h-48 max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Tournament Schedule</h2>
        <p className="mt-2 text-sm text-neutral-500">Daily, weekly and special tournaments for every kind of player.</p>
      </div>

      {categories.length === 0 ? (
        <Card className="mx-auto max-w-xl border-dashed border-fuchsia-200 bg-fuchsia-50/40">
          <CardContent className="flex flex-col items-center px-6 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-fuchsia-100 text-fuchsia-700">
              <Trophy className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-neutral-900">No tournaments published yet</h3>
            <p className="mt-2 text-sm text-neutral-500">Please check back soon. New Arena League tournaments will appear here.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {categories.map(category => {
            const Icon = getIcon(category.icon);
            return (
              <Card key={category.id} className="border-border/60">
                <CardContent className="p-6">
                  <div className="mb-4 flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-gradient text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-bold text-neutral-900">{category.name}</h3>
                  </div>
                  <p className="text-sm text-neutral-500">{category.description}</p>
                  <div className="mt-4 space-y-2 text-sm">
                    <div className="flex items-center gap-2 text-neutral-600">
                      <Calendar className="h-4 w-4 text-fuchsia-600" />
                      {category.schedule_text}
                    </div>
                    <div className="flex items-center gap-2 text-neutral-600">
                      <Coins className="h-4 w-4 text-fuchsia-600" />
                      Prize pool: <span className="font-semibold text-neutral-900">{category.prize_pool}</span>
                    </div>
                    <div className="flex items-center gap-2 text-neutral-600">
                      <Ticket className="h-4 w-4 text-fuchsia-600" />
                      Entry fee: <span className="font-semibold text-neutral-900">{category.entry_fee}</span>
                    </div>
                  </div>
                  <Badge variant="secondary" className="mt-4">{category.fair_play_badge}</Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default TournamentScheduleSection;
