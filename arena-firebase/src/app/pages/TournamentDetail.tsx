import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadTournamentById from '@/actions/loadTournamentById';
import loadRegistrationsByTournament from '@/actions/loadRegistrationsByTournament';
import loadMyRegistration from '@/actions/loadMyRegistration';
import checkInTournament from '@/actions/checkInTournament';
import loadTournamentSlots from '@/actions/loadTournamentSlots';
import releaseSlotLocks from '@/actions/releaseSlotLocks';
import loadDailyQuest from '@/actions/loadDailyQuest';
import loadMatchesByTournament from '@/actions/loadMatchesByTournament';
import loadWalletBalance from '@/actions/loadWalletBalance';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useArenaPassMembership } from '@/app/lib/useArenaPassMembership';
import ArenaPassBadge from '@/app/components/ArenaPassBadge';
import { buildSlotMetaMap, buildTeamGroups, findTeamGroup, getSelectionMode } from '@/app/lib/slots';
import { SUNDAY_SPECIAL_CASH_FEE } from '@/app/lib/walletRules';
import { getCategoryIneligibilityReason, categoryLabel } from '@/app/lib/tournamentEligibility';
import loadActiveFreeRegistration from '@/actions/loadActiveFreeRegistration';
import StatusBadge from '@/app/components/StatusBadge';
import SlotGrid from '@/app/components/SlotGrid';
import SlotBookingDialog from '@/app/components/SlotBookingDialog';
import RoomDetailsCard from '@/app/components/RoomDetailsCard';
import ReportPlayerDialog from '@/app/components/ReportPlayerDialog';
import { formatCurrency, formatDate, initials } from '@/app/lib/format';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { ArrowLeft, Trophy, Users, CalendarClock, AlertTriangle, Lock, Crown, Flag } from 'lucide-react';
import { toast } from 'sonner';
import type { Registration, Match, SlotInfo } from '@/app/lib/types';
import { cn } from '@/lib/utils';

export default function TournamentDetail() {
  const { id } = useParams();
  const user = useUser();
  const navigate = useNavigate();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const { plan: passPlan, isActiveMember: isPassMember, availableCoupons } = useArenaPassMembership(profile?.id ?? null);
  const [insufficientOpen, setInsufficientOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<Registration | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [bookingOpen, setBookingOpen] = useState(false);

  const [rows, loading] = useLoadAction(loadTournamentById, [], { id });
  const tournament = rows?.[0];

  const [registrations, , , refreshRegs]: [Registration[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadRegistrationsByTournament, [], { tournamentId: id });
  const [myRegRows, , , refreshMyReg] = useLoadAction(loadMyRegistration, [], {
    tournamentId: id,
    userEmail: user?.email,
  });
  const [slotRows, , , refreshSlots]: [SlotInfo[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadTournamentSlots,
    [],
    { tournamentId: id },
  );
  const [releaseLocks] = useMutateAction(releaseSlotLocks);
  const [checkIn, checkingIn] = useMutateAction(checkInTournament);
  const [matches]: [Match[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMatchesByTournament,
    [],
    { tournamentId: id },
  );
  const [questRows] = useLoadAction(
    loadDailyQuest,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile && !!tournament?.is_sunday_special },
  );
  const [balanceRows, , , refreshBalance] = useLoadAction(
    loadWalletBalance,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );

  const isRegistered = (myRegRows ?? []).length > 0;
  const myRegistration = myRegRows?.[0];
  const isCheckedIn = myRegistration?.status === 'checked_in';
  const handleTournamentCheckIn = async () => {
    try {
      const result: any = await checkIn({ tournamentId: id });
      if (result?.already_checked_in) toast.info('You are already checked in for this tournament.');
      else toast.success('Tournament check-in completed.');
      await refreshMyReg();
      await refreshRegs();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Tournament check-in could not be completed. Please try again.');
    }
  };
  const coinBalance = questRows?.[0]?.coin_balance ?? 0;
  const walletBalance = balanceRows?.[0]?.balance ?? 0;
  const slotMeta = buildSlotMetaMap(slotRows, profile?.id ?? null);
  const teamSize = Number(tournament?.team_size ?? 1);
  const isPaid = !!tournament && !tournament.is_sunday_special && Number(tournament.entry_fee) > 0;
  const isFreeMatch = !!tournament && !tournament.is_sunday_special && Number(tournament.entry_fee) === 0;
  const selectionMode = getSelectionMode(teamSize, isPaid, !!tournament?.is_sunday_special);
  const teamGroups = tournament ? buildTeamGroups(tournament.max_participants, teamSize) : [];

  const [activeFreeRegRows] = useLoadAction(
    loadActiveFreeRegistration,
    [],
    { playerId: profile?.id ?? null, excludeTournamentId: id },
    { enabled: !!profile && !!id && isFreeMatch },
  );
  const activeFreeMatchTitle = isFreeMatch ? activeFreeRegRows?.[0]?.title ?? null : null;
  const blockedByFreeLimit = !isRegistered && isFreeMatch && !!activeFreeMatchTitle;

  const memberOnlyLocked = !!tournament?.arena_pass_eligible && !isPassMember;

  const priorityWindowActive = (() => {
    if (!tournament?.arena_pass_early_access || !tournament.start_time || isPassMember) return false;
    const minutes = passPlan?.early_access_minutes ?? 0;
    const opensForEveryoneAt = new Date(tournament.start_time).getTime() - minutes * 60000;
    return Date.now() < opensForEveryoneAt;
  })();

  const categoryIneligibilityReason = tournament
    ? getCategoryIneligibilityReason(tournament, {
        tierKey: isPassMember ? (passPlan?.tier_key ?? 'normal') : 'normal',
        isApprovedCreator: !!profile?.is_approved_creator,
      })
    : null;

  const canJoin =
    tournament &&
    tournament.status !== 'completed' &&
    tournament.status !== 'cancelled' &&
    !isRegistered &&
    !blockedByFreeLimit &&
    !memberOnlyLocked &&
    !priorityWindowActive &&
    !categoryIneligibilityReason;

  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) refreshSlots();
    }, 7000);
    return () => clearInterval(interval);
  }, [refreshSlots]);

  useEffect(() => {
    return () => {
      if (selected.length > 0 && profile?.id && id) {
        releaseLocks({ tournamentId: id, playerId: profile.id, slotNumbers: selected }).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSlot = (slotNumber: number) => {
    if (!canJoin) return;
    const meta = slotMeta.get(slotNumber);
    if (meta && meta.state !== 'locked_by_me') return;

    if (selectionMode === 'team-partial') {
      // Paid Duo/Squad: a player can book any number of the open seats
      // within a single team - not necessarily the whole team at once.
      // Picking a seat in a different team clears the previous selection
      // since only one team can be booked per join action.
      const group = findTeamGroup(teamGroups, slotNumber);
      if (!group) return;
      const groupSlotNumbers = group.rows.map(r => r.slotNumber);
      setSelected(prev => {
        const currentTeamIndex = prev.length > 0 ? findTeamGroup(teamGroups, prev[0])?.teamIndex : null;
        const sameTeam = currentTeamIndex === group.teamIndex;
        const base = sameTeam ? prev : [];
        if (base.includes(slotNumber)) return base.filter(s => s !== slotNumber);
        if (!groupSlotNumbers.includes(slotNumber)) return base;
        return [...base, slotNumber];
      });
      return;
    }

    if (selectionMode === 'single') {
      // Free / Sunday Special Duo/Squad: a player can only hold one open
      // position for himself at a time.
      setSelected(prev => (prev.includes(slotNumber) ? [] : [slotNumber]));
      return;
    }

    if (selectionMode === 'single-solo') {
      // Solo Free / Sunday Special: only one slot allowed. Tapping a second
      // slot while one is already selected is blocked with a toast instead
      // of silently swapping the selection.
      setSelected(prev => {
        if (prev.includes(slotNumber)) return [];
        if (prev.length > 0) {
          toast.error('You can only select one slot for this match');
          return prev;
        }
        return [slotNumber];
      });
      return;
    }

    // Solo paid tournaments: unlimited multi-select, capped only by
    // remaining open capacity.
    setSelected(prev => (prev.includes(slotNumber) ? prev.filter(s => s !== slotNumber) : [...prev, slotNumber]));
  };

  const handleProceed = () => {
    if (!profile || !tournament || selected.length === 0) return;
    if (!tournament.is_sunday_special && Number(tournament.entry_fee) > 0 && walletBalance < Number(tournament.entry_fee) * selected.length) {
      setInsufficientOpen(true);
      return;
    }
    if (tournament.is_sunday_special && walletBalance < SUNDAY_SPECIAL_CASH_FEE) {
      setInsufficientOpen(true);
      return;
    }
    setBookingOpen(true);
  };

  const handleBooked = () => {
    setSelected([]);
    refreshMyReg();
    refreshRegs();
    refreshSlots();
    refreshBalance();
  };

  if (loading || !tournament) {
    return <div className="p-8 text-sm text-muted-foreground">Loading tournament...</div>;
  }

  const rounds = Array.from(new Set((matches ?? []).map(m => m.round_number))).sort((a, b) => a - b);
  const slotsForBooking = selected;
  const maxSelectable = selectionMode === 'single' || selectionMode === 'single-solo' ? 1 : undefined;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <Link to="/tournaments" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to tournaments
      </Link>

      <Card className="overflow-hidden">
        <div className="aspect-[16/6] w-full overflow-hidden bg-muted">
          <img src={tournament.banner_url || '/assets/images/default.svg'} alt="" className="h-full w-full object-cover" />
        </div>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <StatusBadge status={tournament.status} />
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium capitalize text-muted-foreground">
                  {tournament.mode_name || 'Tournament'}
                </span>
                {tournament.category !== 'regular' && (
                  <span className="rounded-full bg-fuchsia-500/10 px-2 py-0.5 text-xs font-medium text-fuchsia-700">
                    {categoryLabel(tournament.category)}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold">{tournament.title}</h1>
              <p className="text-sm text-muted-foreground">{tournament.game_name}</p>
            </div>
            {isRegistered ? (
              <div className="flex flex-wrap gap-2">
                <Button disabled>{isCheckedIn ? 'Checked In' : 'Registered'}</Button>
                {tournament.check_in_available && !isCheckedIn && (
                  <Button onClick={handleTournamentCheckIn} disabled={checkingIn}>
                    {checkingIn ? 'Checking in...' : 'Check in now'}
                  </Button>
                )}
              </div>
            ) : blockedByFreeLimit ? (
              <Button disabled variant="secondary">
                Join unavailable
              </Button>
            ) : memberOnlyLocked ? (
              <Button asChild variant="secondary">
                <Link to="/arena-pass">
                  <Lock className="mr-2 h-4 w-4" /> Members only
                </Link>
              </Button>
            ) : categoryIneligibilityReason ? (
              <Button asChild variant="secondary">
                <Link to="/arena-pass">
                  <Lock className="mr-2 h-4 w-4" /> {categoryLabel(tournament.category)} only
                </Link>
              </Button>
            ) : priorityWindowActive ? (
              <Button disabled variant="secondary">
                Members joining first
              </Button>
            ) : (
              canJoin && (
                <Button
                  onClick={handleProceed}
                  disabled={selected.length === 0}
                  className={cn(selected.length > 0 && 'border-none bg-brand-gradient text-white shadow-brand hover:opacity-90')}
                >
                  {selected.length === 0
                    ? 'Select a slot below'
                    : tournament.is_sunday_special
                    ? `Join for ${formatCurrency(SUNDAY_SPECIAL_CASH_FEE)} + ${tournament.entry_coins} coins`
                    : Number(tournament.entry_fee) > 0
                    ? `Pay ${formatCurrency(Number(tournament.entry_fee) * selected.length)} & Join`
                    : 'Confirm Join'}
                </Button>
              )
            )}
          </div>

          {tournament.arena_pass_eligible && (
            <p className="flex items-center gap-2 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 p-3 text-sm text-fuchsia-700">
              <Crown className="h-4 w-4 shrink-0" /> This is an Arena Pass member-only tournament.
              {isPassMember && <ArenaPassBadge size="xs" />}
            </p>
          )}

          {priorityWindowActive && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-600">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              Arena Pass members get priority registration for {passPlan?.early_access_minutes ?? 0} minutes before
              open registration starts.
            </p>
          )}

          {categoryIneligibilityReason && (
            <p className="flex items-start gap-2 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 p-3 text-sm text-fuchsia-700">
              <Crown className="mt-0.5 h-4 w-4 shrink-0" /> {categoryIneligibilityReason}
            </p>
          )}

          {blockedByFreeLimit && (
            <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-600">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              You already have an active free-match slot in "{activeFreeMatchTitle}". Leave that match or wait for it to
              finish before joining another free match. Sunday Special and paid matches are not affected.
            </p>
          )}

          <div className="grid grid-cols-2 gap-4 rounded-lg border border-border p-4 sm:grid-cols-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Prize Pool</p>
                <p className="text-sm font-semibold">{formatCurrency(tournament.prize_pool)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Entry Fee</p>
                <p className="text-sm font-semibold">
                  {tournament.is_sunday_special
                    ? `${tournament.entry_coins} coins`
                    : tournament.entry_fee > 0
                    ? formatCurrency(tournament.entry_fee)
                    : 'Free'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Players</p>
                <p className="text-sm font-semibold">
                  {tournament.registered_count}/{tournament.max_participants}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Starts</p>
                <p className="text-sm font-semibold">{formatDate(tournament.start_time)}</p>
              </div>
            </div>
          </div>

          {canJoin && (
            <div className="space-y-2 rounded-lg border border-border p-4">
              <p className="text-sm font-semibold">
                {selectionMode === 'team-partial'
                  ? 'Select seats within a team'
                  : teamSize > 1 || selectionMode === 'single-solo'
                  ? 'Select your slot'
                  : 'Select your slot(s)'}
              </p>
              <p className="text-xs text-muted-foreground">
                {selectionMode === 'team-partial'
                  ? 'Pick one or more open seats within a single team - you do not have to book the whole team at once. Remaining seats in that team stay open for other players to join individually. Locked slots are reserved by another player and free up automatically if unpaid.'
                  : selectionMode === 'single'
                  ? 'Pick one open seat for yourself. Other players will independently fill the remaining seats in the team.'
                  : selectionMode === 'single-solo'
                  ? 'You can only select one slot for this match. Pick a single open slot to reserve it for yourself.'
                  : 'Pick as many open slots as you want for yourself and friends. Each will be reserved for you for a few minutes while you confirm.'}
              </p>
              <SlotGrid
                maxParticipants={tournament.max_participants}
                teamSize={teamSize}
                slotMeta={slotMeta}
                selected={selected}
                onToggle={toggleSlot}
                maxSelectable={maxSelectable}
              />
            </div>
          )}
        </CardContent>
      </Card>

      {isRegistered && tournament.room_id && (
        <RoomDetailsCard roomId={tournament.room_id} roomPassword={tournament.room_password ?? null} />
      )}

      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules">Rules</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="bracket">Bracket & Results</TabsTrigger>
        </TabsList>

        <TabsContent value="rules">
          <Card>
            <CardContent className="p-6 text-sm leading-relaxed text-muted-foreground">
              {tournament.rules || 'No specific rules provided for this tournament.'}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="players">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Registered Players ({registrations?.length ?? 0})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 p-6 pt-0">
              {(registrations ?? []).map(r => (
                <div key={r.id} className="flex items-center gap-3 rounded-lg border border-border p-2.5">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary/10 text-xs text-primary">{initials(r.username)}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium">{r.in_game_name || r.username}</span>
                  {r.is_arena_pass_member && <ArenaPassBadge size="xs" />}
                  {r.slot_number != null && (
                    <span className="text-xs text-muted-foreground">
                      {r.team_slot ? `Team ${r.team_index} - ${r.team_slot}` : `Slot #${r.slot_number}`}
                    </span>
                  )}
                  {r.team_name && <span className="text-xs text-muted-foreground">({r.team_name})</span>}
                  {tournament.status === 'completed' && profile && r.player_id !== profile.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-auto h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
                      onClick={() => setReportTarget(r)}
                    >
                      <Flag className="h-3 w-3" />
                      Report
                    </Button>
                  )}
                </div>
              ))}
              {registrations?.length === 0 && <p className="text-sm text-muted-foreground">No players registered yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bracket">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bracket</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 p-6 pt-0">
              {rounds.length === 0 && <p className="text-sm text-muted-foreground">Bracket not generated yet.</p>}
              {rounds.map(round => (
                <div key={round}>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Round {round}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(matches ?? [])
                      .filter(m => m.round_number === round)
                      .map(m => (
                        <div key={m.id} className="rounded-lg border border-border p-3">
                          <div className="flex items-center justify-between text-sm">
                            <span className={m.winner_id === m.player_a_id ? 'font-semibold text-primary' : ''}>
                              {m.player_a_name ?? 'TBD'}
                            </span>
                            <span className="text-xs text-muted-foreground">{m.player_a_score ?? '-'}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm">
                            <span className={m.winner_id === m.player_b_id ? 'font-semibold text-primary' : ''}>
                              {m.player_b_name ?? 'TBD'}
                            </span>
                            <span className="text-xs text-muted-foreground">{m.player_b_score ?? '-'}</span>
                          </div>
                          <div className="mt-2">
                            <StatusBadge status={m.status} />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {profile && (
        <SlotBookingDialog
          tournament={tournament}
          playerId={profile.id}
          username={profile.username}
          slotNumbers={slotsForBooking}
          walletBalance={walletBalance}
          coinBalance={coinBalance}
          open={bookingOpen}
          onOpenChange={setBookingOpen}
          onBooked={handleBooked}
          onInsufficientBalance={() => setInsufficientOpen(true)}
          availableCoupons={availableCoupons}
        />
      )}

      <Dialog open={insufficientOpen} onOpenChange={setInsufficientOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-red-600">Insufficient Balance</DialogTitle>
          </DialogHeader>
          <div className="rounded-lg bg-red-50 p-4 text-center">
            <p className="text-sm font-medium text-red-600">You need additional funds to join this tournament</p>
            <div className="mt-4 space-y-2 text-left">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Current Balance</span>
                <span className="font-semibold">{formatCurrency(walletBalance)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Required Amount</span>
                <span className="font-semibold">
                  {formatCurrency(
                    tournament.is_sunday_special
                      ? SUNDAY_SPECIAL_CASH_FEE
                      : Number(tournament.entry_fee) * Math.max(selected.length, 1)
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-red-100 pt-2 text-sm">
                <span className="font-semibold">Shortfall</span>
                <span className="font-semibold text-red-600">
                  {formatCurrency(
                    Math.max(
                      (tournament.is_sunday_special
                        ? SUNDAY_SPECIAL_CASH_FEE
                        : Number(tournament.entry_fee) * Math.max(selected.length, 1)) - walletBalance,
                      0
                    )
                  )}
                </span>
              </div>
            </div>
          </div>
          <DialogFooter className="flex-row gap-2 sm:justify-between">
            <DialogClose asChild>
              <Button variant="outline" className="flex-1">
                Cancel
              </Button>
            </DialogClose>
            <Button
              className="flex-1 bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                setInsufficientOpen(false);
                navigate('/wallet');
              }}
            >
              Add Money
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReportPlayerDialog
        open={!!reportTarget}
        onOpenChange={open => {
          if (!open) setReportTarget(null);
        }}
        playerName={reportTarget?.in_game_name || reportTarget?.username || 'this player'}
      />
    </div>
  );
}
