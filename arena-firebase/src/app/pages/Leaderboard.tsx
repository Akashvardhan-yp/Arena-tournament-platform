import { useEffect, useState } from 'react';
import { useUser, useLoadAction } from '@arena/firebase-data';
import loadLeaderboardToday from '@/actions/loadLeaderboardToday';
import loadLeaderboardAllTime from '@/actions/loadLeaderboardAllTime';
import loadMembershipLeaderboard from '@/actions/loadMembershipLeaderboard';
import loadLeaderboardUnlockStatus from '@/actions/loadLeaderboardUnlockStatus';
import ArenaPassBadge from '@/app/components/ArenaPassBadge';
import LeaderboardLocked from '@/app/components/LeaderboardLocked';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { initials, formatCurrency } from '@/app/lib/format';
import { Trophy } from 'lucide-react';

type LeaderboardRow = {
  id: number;
  username: string;
  avatar_url: string | null;
  favorite_game_name: string | null;
  winnings: number;
  total_wins?: number;
  total_matches?: number;
};

type LeaderboardUnlockStatus = {
  total_matches: number;
  created_at: string;
  account_age_days: number;
  unlocked: boolean;
};

const medalColors = ['text-yellow-500', 'text-neutral-400', 'text-amber-700'];

export default function Leaderboard() {
  const user = useUser();
  const isAdmin = user?.roles?.some(r => ['admin', 'moderator'].includes(r.toLowerCase()));
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [unlockRows, unlockLoading]: [LeaderboardUnlockStatus[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(
      loadLeaderboardUnlockStatus,
      [],
      { playerId: profile?.id ?? null },
      { enabled: !isAdmin && !!profile },
    );

  const [view, setView] = useState<'today' | 'all' | 'members'>('today');
  const [todayRows, todayLoading, , reloadToday]: [LeaderboardRow[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadLeaderboardToday, [], {});
  const [allRows, allLoading, , reloadAll]: [LeaderboardRow[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadLeaderboardAllTime, [], {});
  const [memberRows, memberLoading, , reloadMembers]: [LeaderboardRow[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMembershipLeaderboard, [], {});

  const refreshAll = () => {
    reloadToday();
    reloadAll();
    reloadMembers();
  };

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshAll();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refreshAll);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refreshAll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = view === 'today' ? todayRows : view === 'all' ? allRows : memberRows;
  const loading = view === 'today' ? todayLoading : view === 'all' ? allLoading : memberLoading;

  const unlockStatus = unlockRows?.[0];
  const isLocked = !isAdmin && !!profile && !unlockLoading && unlockStatus && !unlockStatus.unlocked;

  if (isLocked) {
    return (
      <div className="mx-auto max-w-4xl p-4 md:p-8">
        <PageHeader title="Leaderboard" description="Top players ranked by prize winnings." />
        <LeaderboardLocked
          matchesPlayed={unlockStatus.total_matches ?? 0}
          accountAgeDays={unlockStatus.account_age_days ?? 0}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Leaderboard"
        description="Top players ranked by prize winnings."
      />

      <Tabs value={view} onValueChange={v => setView(v as 'today' | 'all' | 'members')} className="mb-6">
        <TabsList>
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="all">All-time</TabsTrigger>
          <TabsTrigger value="members">Arena Pass</TabsTrigger>
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading leaderboard...</p>}
          {(rows ?? []).map((r, i) => (
            <div key={r.id} className="flex items-center gap-4 p-4">
              <div className="w-6 text-center font-bold text-muted-foreground">
                {i < 3 ? <Trophy className={`mx-auto h-5 w-5 ${medalColors[i]}`} /> : i + 1}
              </div>
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-primary/10 text-primary">{initials(r.username)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold">{r.username}</p>
                  {view === 'members' && <ArenaPassBadge size="xs" />}
                </div>
                <p className="truncate text-xs text-muted-foreground">{r.favorite_game_name ?? 'No favorite game'}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-primary">{formatCurrency(r.winnings)}</p>
                {(view === 'all' || view === 'members') && (
                  <p className="text-xs text-muted-foreground">
                    {r.total_wins ?? 0}W / {r.total_matches ?? 0}M
                  </p>
                )}
              </div>
            </div>
          ))}
          {rows?.length === 0 && !loading && (
            <p className="p-6 text-sm text-muted-foreground">
              {view === 'today' ? 'No winnings recorded today yet.' : view === 'members' ? 'No Arena Pass members yet.' : 'No players yet.'}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
