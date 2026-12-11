import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadGiveaways from '@/actions/loadGiveaways';
import enterGiveaway from '@/actions/enterGiveaway';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatRelativeTime } from '@/app/lib/format';
import { toast } from 'sonner';
import { Gift, Trophy, Users } from 'lucide-react';
import type { Giveaway } from '@/app/lib/types';

export default function Giveaways() {
  const user = useUser();
  const [profile, playerLoading] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [giveaways, loading, , refresh]: [Giveaway[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadGiveaways,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !playerLoading && !!profile },
  );
  const [enter, entering] = useMutateAction(enterGiveaway);

  const handleEnter = async (giveawayId: number) => {
    if (!profile) return;
    try {
      await enter({ giveawayId, playerId: profile.id });
      toast.success("You're entered! Good luck.");
      refresh();
    } catch {
      toast.error('Failed to enter giveaway.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader title="Giveaways" description="Enter active giveaways for a chance to win." />

      {loading && <p className="text-sm text-muted-foreground">Loading giveaways...</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {(giveaways ?? []).map(g => {
          const ended = g.status === 'ended';
          return (
            <Card key={g.id}>
              {g.image_url && <img src={g.image_url} alt="" className="h-32 w-full rounded-t-xl object-cover" />}
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Gift className="h-4 w-4 text-primary" /> {g.title}
                  </CardTitle>
                  <StatusBadge status={g.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{g.description}</p>
                <p className="text-sm font-semibold text-primary">Prize: {g.prize}</p>
                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {g.entry_count ?? 0} entries
                  </span>
                  <span>{ended ? 'Ended' : `Ends ${formatRelativeTime(g.ends_at)}`}</span>
                </div>
                {ended && g.winner_username ? (
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 p-2.5 text-sm font-medium text-emerald-700">
                    <Trophy className="h-4 w-4" /> Winner: {g.winner_username}
                  </div>
                ) : ended ? (
                  <p className="text-sm text-muted-foreground">Winner will be announced soon.</p>
                ) : g.has_entered ? (
                  <Button disabled variant="outline" className="w-full">
                    Entered
                  </Button>
                ) : (
                  <Button className="w-full" disabled={entering} onClick={() => handleEnter(g.id)}>
                    Enter Giveaway
                  </Button>
                )}
                <p className="text-[11px] text-muted-foreground">Ends on {formatDateTime(g.ends_at)}</p>
              </CardContent>
            </Card>
          );
        })}
        {giveaways?.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground">No giveaways right now. Check back soon!</p>
        )}
      </div>
    </div>
  );
}
