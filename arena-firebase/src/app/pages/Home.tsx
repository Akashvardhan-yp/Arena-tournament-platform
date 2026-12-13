import { useMemo } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import { useUser } from '@arena/firebase-data';
import loadContentBlocks from '@/actions/loadContentBlocks';
import loadTournaments from '@/actions/loadTournaments';
import loadWalletBalance from '@/actions/loadWalletBalance';
import loadMyRank from '@/actions/loadMyRank';
import loadDailyQuest from '@/actions/loadDailyQuest';
import loadCommunityPosts from '@/actions/loadCommunityPosts';
import { groupCommunityPosts } from '@/app/lib/communityPosts';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useArenaPassMembership } from '@/app/lib/useArenaPassMembership';
import ArenaPassPromoCard from '@/app/components/ArenaPassPromoCard';
import TournamentCard from '@/app/components/TournamentCard';
import DailyQuest from '@/app/components/DailyQuest';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { formatCurrency, formatRelativeTime } from '@/app/lib/format';
import { Trophy, TrendingUp, Crown, Flame, Megaphone, Gift, Pin, DollarSign, Handshake, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ContentBlock, Tournament } from '@/app/lib/types';
import AppLogo from '@/app/components/AppLogo';

export default function Home() {
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { plan: passPlan, isActiveMember: isPassMember } = useArenaPassMembership(profile?.id ?? null);
  const [blocks]: [ContentBlock[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadContentBlocks,
    [],
    {},
  );
  const [tournaments, tournamentsLoading]: [Tournament[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadTournaments,
    [],
    { gameId: null, status: null, modeId: null },
  );
  const featuredTournaments = (tournaments ?? []).filter(t => t.is_featured).slice(0, 4);
  const [communityPosts] = useLoadAction(loadCommunityPosts, [], {});
  const latestPosts = useMemo(() => groupCommunityPosts(communityPosts ?? []).slice(0, 3), [communityPosts]);
  const [balanceRows] = useLoadAction(loadWalletBalance, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [rankRows] = useLoadAction(loadMyRank, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [questRows, , , refreshQuest] = useLoadAction(
    loadDailyQuest,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );

  const hero = useMemo(() => blocks?.find((b: ContentBlock) => b.block_key === 'hero_banner'), [blocks]);
  const heroTitle = hero?.title?.replace(/EsportsArena/gi, 'Arena League') ?? 'Welcome to Arena League';
  const heroSubtitle = hero?.subtitle ?? 'Join daily tournaments, compete with the best, and win exciting prizes!';
  const balance = balanceRows?.[0]?.balance ?? 0;
  const rank = rankRows?.[0]?.rank ?? null;
  const totalWins = profile?.total_wins ?? 0;
  const totalMatches = profile?.total_matches ?? 0;
  const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
  const quest = questRows?.[0] ?? null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-2.5 sm:p-4 md:space-y-8 md:p-8">
      <div className="flex justify-center py-2 md:hidden">
        <AppLogo size="lg" showWordmark className="max-w-[240px]" />
      </div>
      <Card className="overflow-hidden rounded-3xl border-none bg-brand-gradient text-white shadow-brand">
        <CardContent className="flex min-h-[178px] flex-col items-start justify-between gap-5 p-5 sm:p-6 md:min-h-0 md:p-8">
          <div className="max-w-xl">
            <h1 className="text-[27px] font-bold leading-tight sm:text-3xl md:text-4xl">{heroTitle}</h1>
            <p className="mt-2.5 max-w-2xl text-sm leading-5 text-white/85 md:text-base">
              {heroSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-fuchsia-700 shadow-sm transition-transform hover:scale-[1.02]"
            >
              <Flame className="h-4 w-4" /> Join Tournament
            </Link>
            <Link
              to="/leaderboard"
              className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white shadow-sm backdrop-blur transition-colors hover:bg-white/20"
            >
              View Leaderboard
            </Link>
          </div>
        </CardContent>
      </Card>

      <ArenaPassPromoCard plan={passPlan} isActiveMember={isPassMember} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 md:gap-4">
        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardContent className="flex min-h-[88px] items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Total Earnings</p>
              <p className="mt-1 text-[21px] font-bold leading-none">{formatCurrency(balance)}</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardContent className="flex min-h-[88px] items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Tournaments Won</p>
              <p className="mt-1 text-[21px] font-bold leading-none">{totalWins}</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Trophy className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardContent className="flex min-h-[88px] items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Win Rate</p>
              <p className="mt-1 text-[21px] font-bold leading-none">{winRate}%</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/60 shadow-sm">
          <CardContent className="flex min-h-[88px] items-center justify-between gap-3 p-4">
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">Current Rank</p>
              <p className="mt-1 text-[21px] font-bold leading-none">{rank ? `#${rank}` : '-'}</p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fuchsia-100 text-fuchsia-600">
              <Crown className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {profile && <DailyQuest playerId={profile.id} quest={quest} onRefresh={refreshQuest} />}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link to="/giveaways">
          <Card className="rounded-2xl transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Giveaways</p>
                <p className="text-xs text-muted-foreground">Enter to win prizes</p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </section>

      <section className="space-y-4">
        <Link to="/community">
          <Card className="rounded-2xl transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                <Megaphone className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Community</p>
                <p className="text-xs text-muted-foreground">Latest news & updates</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link to="/partners">
          <Card className="rounded-2xl transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                <Handshake className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Partners & Sponsorship</p>
                <p className="text-xs text-muted-foreground">Meet our partners & sponsors</p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link to="/social-media">
          <Card className="rounded-2xl transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-3 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                <Share2 className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">Social Media & Networks</p>
                <p className="text-xs text-muted-foreground">Follow us everywhere</p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </section>

      {tournamentsLoading && featuredTournaments.length === 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Featured Tournaments</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[0, 1].map(i => (
              <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        </section>
      )}

      {featuredTournaments.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Featured Tournaments</h2>
            <Link to="/tournaments" className="text-sm font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {featuredTournaments.map(t => (
              <TournamentCard key={t.id} tournament={t} />
            ))}
          </div>
        </section>
      )}

      {latestPosts.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Community</h2>
            <Link to="/community" className="text-sm font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-4">
            {latestPosts.map(post => (
              <Card key={post.id} className={post.is_pinned ? 'border-primary/40' : undefined}>
                <CardContent className="p-5">
                  <div className="mb-3 flex items-center gap-3">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="bg-primary/10 text-primary">
                        <Megaphone className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{post.author_name}</p>
                      <p className="text-xs text-muted-foreground">{formatRelativeTime(post.created_at)}</p>
                    </div>
                    {post.is_pinned && (
                      <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                        <Pin className="h-3 w-3" /> Pinned
                      </span>
                    )}
                  </div>
                  <h3 className="mb-1 font-bold">{post.title}</h3>
                  <p className="line-clamp-2 whitespace-pre-line text-sm text-muted-foreground">{post.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
