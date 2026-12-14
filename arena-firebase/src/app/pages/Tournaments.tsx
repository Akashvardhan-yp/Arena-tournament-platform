import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLoadAction } from '@arena/firebase-data';
import loadTournaments from '@/actions/loadTournaments';
import loadGames from '@/actions/loadGames';
import loadGameModes from '@/actions/loadGameModes';
import TournamentCard from '@/app/components/TournamentCard';
import PageHeader from '@/app/components/PageHeader';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Game, GameMode, Tournament } from '@/app/lib/types';
import { Radio, CalendarClock, CheckCircle2 } from 'lucide-react';

const STATUS_OPTIONS = ['all', 'upcoming', 'live', 'completed', 'cancelled'];

export default function Tournaments() {
  const [searchParams, setSearchParams] = useSearchParams();
  const gameId = searchParams.get('gameId');
  const [status, setStatus] = useState('all');
  const [modeId, setModeId] = useState(searchParams.get('modeId') ?? 'all');

  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadGames, [], {});
  const [modes]: [GameMode[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadGameModes,
    [],
    { gameId },
    { enabled: !!gameId },
  );
  const [tournaments, loading]: [Tournament[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadTournaments,
    [],
    {
      gameId: gameId || null,
      status: status === 'all' ? null : status,
      modeId: modeId === 'all' ? null : modeId,
    },
  );

  const selectedGameName = useMemo(() => games?.find(g => String(g.id) === gameId)?.name, [games, gameId]);

  const groups = useMemo(() => {
    const list = tournaments ?? [];
    const byTime = (a: Tournament, b: Tournament) => {
      const at = a.start_time ? new Date(a.start_time).getTime() : Infinity;
      const bt = b.start_time ? new Date(b.start_time).getTime() : Infinity;
      return at - bt;
    };
    const live = list.filter(t => t.status === 'live').sort(byTime);
    const upcoming = list.filter(t => t.status === 'upcoming' && t.category !== 'igl').sort(byTime);
    const igl = list.filter(t => t.status === 'upcoming' && t.category === 'igl').sort(byTime);
    const completed = list
      .filter(t => t.status === 'completed' || t.status === 'cancelled')
      .sort((a, b) => {
        const at = a.start_time ? new Date(a.start_time).getTime() : -Infinity;
        const bt = b.start_time ? new Date(b.start_time).getTime() : -Infinity;
        return bt - at;
      });
    return { live, igl, upcoming, completed };
  }, [tournaments]);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader
        title="Tournaments"
        description={selectedGameName ? `Showing tournaments for ${selectedGameName}` : 'Browse and join tournaments across all games.'}
      />

      <div className="mb-6 flex flex-wrap gap-3">
        <Select
          value={gameId ?? 'all'}
          onValueChange={v => {
            setModeId('all');
            setSearchParams(v === 'all' ? {} : { gameId: v });
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Game" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Games</SelectItem>
            {(games ?? []).map(g => (
              <SelectItem key={g.id} value={String(g.id)}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map(s => (
              <SelectItem key={s} value={s} className="capitalize">
                {s === 'all' ? 'All Statuses' : s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={modeId} onValueChange={setModeId} disabled={!gameId}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Format" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Formats</SelectItem>
            {(modes ?? []).map(m => (
              <SelectItem key={m.id} value={String(m.id)}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading tournaments...</p>
      ) : (
        <div className="mx-auto max-w-4xl space-y-8">
          {groups.live.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-red-600">
                <Radio className="h-4 w-4 animate-pulse" /> Live Now
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {groups.live.map(t => (
                  <TournamentCard key={t.id} tournament={t} />
                ))}
              </div>
            </section>
          )}

          {groups.igl.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-600">
                <CalendarClock className="h-4 w-4" /> IGL — Long-term Special Matches
              </h2>
              <p className="mb-3 text-xs text-muted-foreground">Scheduled well in advance. Check each match date and book an available slot early.</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {groups.igl.map(t => <TournamentCard key={t.id} tournament={t} />)}
              </div>
            </section>
          )}

          {groups.upcoming.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-primary">
                <CalendarClock className="h-4 w-4" /> Upcoming, soonest first
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {groups.upcoming.map(t => (
                  <TournamentCard key={t.id} tournament={t} />
                ))}
              </div>
            </section>
          )}

          {groups.completed.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <CheckCircle2 className="h-4 w-4" /> Past Tournaments, most recent first
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {groups.completed.map(t => (
                  <TournamentCard key={t.id} tournament={t} />
                ))}
              </div>
            </section>
          )}

          {(tournaments ?? []).length === 0 && <p className="text-sm text-muted-foreground">No tournaments found.</p>}
        </div>
      )}
    </div>
  );
}
