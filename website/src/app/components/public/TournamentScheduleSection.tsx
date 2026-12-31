import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getIcon } from '@/app/lib/icon-map';
import { Calendar, Coins, Ticket } from 'lucide-react';
import type { TournamentCategory } from '@/app/lib/types';

type TournamentScheduleSectionProps = {
  categories: TournamentCategory[];
};

function TournamentScheduleSection({ categories }: TournamentScheduleSectionProps) {
  if (categories.length === 0) {
    return (
      <section id="tournaments" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-2xl rounded-2xl border border-border/60 bg-neutral-50 p-8 text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-neutral-900">Tournament listings</h2>
          <p className="mt-3 text-sm leading-6 text-neutral-600">
            Event listings will appear here when they are published. Check the Arena League app for current availability,
            eligibility, event rules and schedules before participating.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section id="tournaments" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Tournament Schedule</h2>
        <p className="mt-2 text-sm text-neutral-500">Daily, weekly and special tournaments for every kind of player.</p>
      </div>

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

                <Badge variant="secondary" className="mt-4">
                  {category.fair_play_badge}
                </Badge>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

export default TournamentScheduleSection;
