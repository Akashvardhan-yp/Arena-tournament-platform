import { Card, CardContent } from '@/components/ui/card';
import { getIcon } from '@/app/landing/icon-map';
import type { Game } from '@/app/landing/types';

type GamesSectionProps = {
  games: Game[];
};

function GamesSection({ games }: GamesSectionProps) {
  if (games.length === 0) return null;

  return (
    <section id="games" className="bg-neutral-50 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto mb-10 max-w-xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Supported Games</h2>
          <p className="mt-2 text-sm text-neutral-500">
            Compete across the biggest titles with tournaments designed for every skill level.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {games.map(game => {
            const Icon = getIcon(game.icon);
            return (
              <Card key={game.id} className="overflow-hidden border-border/60 transition hover:shadow-lg">
                <div className="flex h-32 items-center justify-center bg-brand-gradient text-white">
                  <Icon className="h-12 w-12" />
                </div>
                <CardContent className="p-5">
                  <h3 className="text-base font-bold text-neutral-900">{game.name}</h3>
                  <p className="mt-1.5 text-sm text-neutral-500">{game.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default GamesSection;
