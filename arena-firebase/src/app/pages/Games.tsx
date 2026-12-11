import { useMemo, useState } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadGames from '@/actions/loadGames';
import GameCard from '@/app/components/GameCard';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Search, X, Gamepad2 } from 'lucide-react';
import type { Game } from '@/app/lib/types';

export default function Games() {
  const [games, loading]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadGames, [], {});
  const [search, setSearch] = useState('');

  const filteredGames = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return games ?? [];
    return (games ?? []).filter(g => g.name.toLowerCase().includes(query));
  }, [games, search]);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader title="Games" description="Browse all supported games and their tournaments." />

      <Card className="mb-6 overflow-hidden rounded-3xl border-none bg-brand-gradient text-white shadow-brand">
        <CardContent className="p-4 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/80" />
            <Input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search games by name..."
              className="h-12 rounded-2xl border-white/30 bg-white/10 pl-11 pr-11 text-base text-white placeholder:text-white/70 focus-visible:ring-white/60"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white transition-colors hover:bg-white/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading games...</p>
      ) : filteredGames.length === 0 ? (
        <Card className="rounded-2xl border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 p-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Gamepad2 className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-foreground">No games found for your search</p>
            <p className="text-xs text-muted-foreground">Try a different name or clear the search to see all games.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="mx-auto flex max-w-4xl flex-col gap-4">
          {filteredGames.map(g => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      )}
    </div>
  );
}
