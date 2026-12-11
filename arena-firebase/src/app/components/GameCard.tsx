import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import type { Game } from '@/app/lib/types';
import { ChevronRight } from 'lucide-react';

export default function GameCard({ game }: { game: Game }) {
  return (
    <Link to={`/games/${game.id}/modes`}>
      <Card className="overflow-hidden transition-shadow hover:shadow-md">
        <div className="flex items-center gap-4 p-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-muted ring-1 ring-border">
            <img
              src={game.icon_url || game.banner_url || '/assets/images/default.svg'}
              alt={game.name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold leading-tight">{game.name}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {game.description || 'No description available for this game yet.'}
            </p>
          </div>
          <div className="hidden shrink-0 sm:block">
            <Button className="border-none bg-brand-gradient text-white shadow-brand hover:opacity-90" tabIndex={-1}>
              View Modes
            </Button>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground sm:hidden" />
        </div>
      </Card>
    </Link>
  );
}
