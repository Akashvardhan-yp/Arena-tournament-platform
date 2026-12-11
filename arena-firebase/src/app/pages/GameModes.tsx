import { useParams, Link } from 'react-router-dom';
import { useLoadAction } from '@arena/firebase-data';
import loadGames from '@/actions/loadGames';
import loadGameModes from '@/actions/loadGameModes';
import { Card, CardContent } from '@/components/ui/card';
import PageHeader from '@/app/components/PageHeader';
import { ChevronLeft, Users } from 'lucide-react';
import type { Game, GameMode } from '@/app/lib/types';

export default function GameModes() {
  const { gameId } = useParams();

  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadGames, [], {});
  const [modes, loading]: [GameMode[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadGameModes,
    [],
    { gameId },
  );

  const game = games?.find(g => String(g.id) === gameId);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <Link to="/games" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> All Games
      </Link>

      <div className="mb-6 flex items-center gap-3">
        <img
          src={game?.icon_url || '/assets/images/default.svg'}
          alt=""
          className="h-12 w-12 rounded-full border border-border object-cover"
        />
        <PageHeader
          title={game ? `${game.name} Modes` : 'Game Modes'}
          description="Pick a mode to see matching tournaments."
        />
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading modes...</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {(modes ?? []).map(m => (
            <Link key={m.id} to={`/tournaments?gameId=${gameId}&modeId=${m.id}`}>
              <Card className="group h-full overflow-hidden rounded-2xl transition-shadow hover:shadow-md">
                <CardContent className="flex flex-col items-center gap-3 p-5 text-center">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-primary/10">
                    <img
                      src={m.icon_url || '/assets/images/default.svg'}
                      alt=""
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{m.name}</p>
                    <p className="mt-0.5 flex items-center justify-center gap-1 truncate text-xs text-muted-foreground">
                      <Users className="h-3 w-3" />
                      {m.team_size}v{m.team_size}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
          {modes?.length === 0 && (
            <p className="col-span-full text-sm text-muted-foreground">No modes available for this game yet.</p>
          )}
        </div>
      )}
    </div>
  );
}
