import { useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useArenaPassMembership } from '@/app/lib/useArenaPassMembership';
import loadArenaPassPerks from '@/actions/loadArenaPassPerks';
import loadArenaPassPartnerDeals from '@/actions/loadArenaPassPartnerDeals';
import loadWalletBalance from '@/actions/loadWalletBalance';
import subscribeArenaPass from '@/actions/subscribeArenaPass';
import cancelArenaPassSubscription from '@/actions/cancelArenaPassSubscription';
import PageHeader from '@/app/components/PageHeader';
import SlideToConfirm from '@/app/components/SlideToConfirm';
import ArenaPassBadge from '@/app/components/ArenaPassBadge';
import DepositDialog from '@/app/components/DepositDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency, formatDate } from '@/app/lib/format';
import {
  DURATION_ORDER,
  DURATION_LABELS,
  findDuration,
  savingsVsMonthly,
  tierGradientClass,
} from '@/app/lib/arenaPassTiers';
import {
  Crown,
  Percent,
  Ticket,
  Lock,
  Timer,
  BadgeCheck,
  Gift,
  Users,
  Store,
  Sparkles,
  ExternalLink,
  Loader2,
  Check,
  Sparkle,
  ArrowDownToLine,
} from 'lucide-react';
import type { ArenaPassDurationKey, ArenaPassPerk, ArenaPassPlan, ArenaPassPartnerDeal } from '@/app/lib/types';

const ICONS: Record<string, typeof Sparkles> = {
  percent: Percent,
  ticket: Ticket,
  lock: Lock,
  timer: Timer,
  crown: Crown,
  'badge-check': BadgeCheck,
  gift: Gift,
  users: Users,
  store: Store,
  sparkles: Sparkles,
};

export default function ArenaPass() {
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const {
    tiers,
    activeTier,
    subscription,
    isActiveMember,
    isLegacyMember,
    availableCoupons,
    loading,
    error,
    refresh,
  } = useArenaPassMembership(profile?.id ?? null);

  const [selectedTierId, setSelectedTierId] = useState<number | null>(null);
  const [selectedDuration, setSelectedDuration] = useState<ArenaPassDurationKey>('monthly');

  const [deals]: [ArenaPassPartnerDeal[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadArenaPassPartnerDeals,
    [],
    { planId: activeTier?.id ?? null },
    { enabled: isActiveMember && !!activeTier },
  );
  const [balanceRows, , , refreshBalance] = useLoadAction(
    loadWalletBalance,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !!profile },
  );
  const walletBalance = balanceRows?.[0]?.balance ?? 0;

  const [subscribe, subscribing] = useMutateAction(subscribeArenaPass);
  const [cancel] = useMutateAction(cancelArenaPassSubscription);
  const [cancelling, setCancelling] = useState(false);
  const [insufficientOpen, setInsufficientOpen] = useState(false);

  const mostPopular = tiers.find(t => t.is_most_popular) ?? tiers[0] ?? null;
  const selectedTier: ArenaPassPlan | null =
    tiers.find(t => t.id === selectedTierId) ?? mostPopular ?? tiers[0] ?? null;
  const selectedDurationRow = findDuration(selectedTier?.durations, selectedDuration);
  const selectedPrice = selectedDurationRow ? Number(selectedDurationRow.price) : 0;

  const [perks, perksLoading]: [ArenaPassPerk[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadArenaPassPerks,
    [],
    { planId: selectedTier?.id ?? null },
    { enabled: !!selectedTier },
  );


  const handleSubscribe = async () => {
    if (!profile || !selectedTier || !selectedDurationRow) return;
    if (walletBalance < selectedPrice) {
      setInsufficientOpen(true);
      return;
    }
    try {
      const rows = await subscribe({
        playerId: profile.id,
        planId: selectedTier.id,
        durationKey: selectedDuration,
        paymentMethod: 'wallet',
      });
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row?.success) {
        refreshBalance();
        setInsufficientOpen(true);
        return;
      }
      toast.success(`Welcome to ${selectedTier.name}! Your coupons have been credited.`);
      refresh();
      refreshBalance();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not activate membership. Please try again.');
    }
  };

  const handleCancel = async () => {
    if (!profile || !subscription) return;
    setCancelling(true);
    try {
      await cancel({ playerId: profile.id, subscriptionId: subscription.id });
      toast.success('Your membership will not renew after the current period ends.');
      refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || tiers.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 p-4 md:p-8">
        <PageHeader title="Arena Pass" description="Play more, save more with membership perks." />
        <Card className="rounded-2xl border-border/60">
          <CardContent className="space-y-3 p-6 text-sm">
            <p className="font-semibold">{error ? 'Arena Pass could not be loaded' : 'No membership plans are available yet'}</p>
            <p className="text-muted-foreground">
              {error ? error.message : 'The administrator has not published any active Arena Pass tiers yet.'}
            </p>
            <Button variant="outline" onClick={refresh}>Retry</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const shortfall = Math.max(selectedPrice - walletBalance, 0);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 p-2.5 sm:p-4 md:space-y-8 md:p-8">
      <PageHeader title="Arena Pass" description="Play more, save more with membership perks." />

      {isActiveMember && subscription && activeTier && (
        <Card className={`overflow-hidden rounded-3xl border-none bg-gradient-to-r ${tierGradientClass(activeTier.badge_style)} text-white shadow-brand`}>
          <CardContent className="flex min-h-[178px] flex-col justify-between gap-5 p-5 sm:p-6 md:min-h-0 md:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20">
                <Crown className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="text-lg font-bold leading-tight sm:text-xl">{activeTier.name}</p>
                <p className="text-sm text-white/85">
                  {DURATION_LABELS[subscription.duration_key]} · {formatCurrency(subscription.plan_price ?? activeTier.price)}
                </p>
              </div>
              <ArenaPassBadge className="ml-auto" label={activeTier.badge_label} badgeStyle={activeTier.badge_style} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-white/10 p-3 text-center">
                <p className="text-[11px] font-medium text-white/80">Status</p>
                <p className="mt-1 text-sm font-semibold capitalize">
                  {subscription.status}
                  {subscription.cancel_at_period_end && ' (ending)'}
                </p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 text-center">
                <p className="text-[11px] font-medium text-white/80">Renews / ends</p>
                <p className="mt-1 text-sm font-semibold">{formatDate(subscription.current_period_end)}</p>
              </div>
              <div className="rounded-xl bg-white/10 p-3 text-center">
                <p className="text-[11px] font-medium text-white/80">Coupons available</p>
                <p className="mt-1 text-sm font-semibold">{availableCoupons.length}</p>
              </div>
            </div>

            {isLegacyMember && (
              <div className="rounded-xl bg-white/15 p-3 text-xs leading-5 text-white/90">
                <span className="font-semibold">Legacy member:</span> you're grandfathered on your original Arena
                Pass pricing and perks. You can preview the new tiers below and switch anytime - your current perks
                stay active until you choose to switch.
              </div>
            )}

            {subscription.discounted_entries_per_month > 0 && (
              <p className="text-xs text-white/85">
                Discounted tournament entries used this month: {subscription.discounted_entries_used_this_month ?? 0}{' '}
                / {subscription.discounted_entries_per_month}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{isActiveMember ? 'Explore tiers' : 'Choose your membership'}</h2>
        </div>

        <div className="mb-4 inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1">
          {DURATION_ORDER.map(key => (
            <button
              key={key}
              onClick={() => setSelectedDuration(key)}
              className={`relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                selectedDuration === key ? 'bg-background shadow-sm' : 'text-muted-foreground'
              }`}
            >
              {DURATION_LABELS[key]}
              {key === 'yearly' && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-400 to-fuchsia-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  Best Value
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {tiers.map(tier => {
            const duration = findDuration(tier.durations, selectedDuration);
            const savings = duration ? savingsVsMonthly(tier, duration) : 0;
            const isSelected = selectedTier?.id === tier.id;
            const isMine = isActiveMember && activeTier?.id === tier.id;
            return (
              <Card
                key={tier.id}
                onClick={() => setSelectedTierId(tier.id)}
                className={`relative cursor-pointer rounded-2xl transition-all ${
                  isSelected ? 'border-primary ring-2 ring-primary' : 'border-border/60'
                } ${tier.is_most_popular ? 'shadow-lg' : 'shadow-sm'}`}
              >
                {tier.is_most_popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="gap-1 bg-gradient-to-r from-amber-400 to-fuchsia-600 text-white">
                      <Sparkle className="h-3 w-3" /> Most Popular
                    </Badge>
                  </div>
                )}
                <CardContent className="space-y-4 p-5 pt-6">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r text-white ${tierGradientClass(tier.badge_style)}`}>
                      <Crown className="h-4 w-4" />
                    </span>
                    <p className="font-bold">{tier.name}</p>
                    {isMine && (
                      <Badge variant="secondary" className="ml-auto">
                        Your plan
                      </Badge>
                    )}
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold">{duration ? formatCurrency(duration.price) : '—'}</p>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs text-muted-foreground">{duration ? DURATION_LABELS[duration.duration_key] : ''}</p>
                      {duration?.badge_label && (
                        <Badge className="h-4 bg-gradient-to-r from-amber-400 to-fuchsia-600 px-1.5 py-0 text-[9px] text-white">
                          {duration.badge_label}
                        </Badge>
                      )}
                    </div>
                    {savings > 0 && (
                      <p className="mt-1 text-xs font-semibold text-emerald-600">Save {formatCurrency(savings)} vs monthly</p>
                    )}
                  </div>
                  <ul className="space-y-1.5 text-xs text-muted-foreground">
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      {tier.monthly_coupon_count} coupons/mo · {formatCurrency(tier.monthly_coupon_value)} each
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      Up to {tier.discounted_entries_per_month} discounted entries/month
                    </li>
                    {tier.has_exclusive_tournaments && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Exclusive members-only tournaments
                      </li>
                    )}
                    {tier.has_leaderboard && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Membership leaderboard access
                      </li>
                    )}
                    {tier.has_partner_deals && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Partner deals & discounts
                      </li>
                    )}
                    {tier.has_priority_notifications && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Priority notifications
                      </li>
                    )}
                    {tier.has_profile_customization && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Profile customization
                      </li>
                    )}
                    {tier.daily_withdrawal_cap > 0 && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Withdraw up to {formatCurrency(tier.daily_withdrawal_cap)}/day ({tier.daily_withdrawal_request_cap} requests)
                      </li>
                    )}
                    {tier.sunday_special_join_cap > 0 && (
                      <li className="flex items-center gap-1.5">
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        Join up to {tier.sunday_special_join_cap} Sunday Special matches/day
                      </li>
                    )}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{selectedTier?.name} perks</h2>
        </div>
        {perksLoading && (perks ?? []).length === 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
            {[0, 1, 2, 3].map(i => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4">
            {(perks ?? []).map(perk => {
              const Icon = ICONS[perk.icon_key] ?? Sparkles;
              return (
                <Card key={perk.id} className="rounded-2xl border-border/60 shadow-sm">
                  <CardContent className="flex items-start gap-3 p-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{perk.title}</p>
                      {perk.description && <p className="text-xs text-muted-foreground">{perk.description}</p>}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {selectedTier && selectedTier.daily_withdrawal_cap > 0 && (
              <Card className="rounded-2xl border-border/60 shadow-sm">
                <CardContent className="flex items-start gap-3 p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <ArrowDownToLine className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {formatCurrency(selectedTier.daily_withdrawal_cap)}/day · {selectedTier.daily_withdrawal_request_cap} requests/day
                    </p>
                    <p className="text-xs text-muted-foreground">Withdrawal limit for {selectedTier.name}</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </section>

      {isActiveMember && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your coupon wallet</h2>
          </div>
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="p-5">
              {availableCoupons.length === 0 ? (
                <p className="text-sm text-muted-foreground">No coupons available right now.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableCoupons.map(c => (
                    <Badge key={c.id} variant="secondary" className="gap-1 py-1.5">
                      <Ticket className="h-3 w-3" />
                      {c.code} · {formatCurrency(c.value)} off
                    </Badge>
                  ))}
                </div>
              )}
              <p className="mt-3 text-xs text-muted-foreground">
                Apply a coupon at checkout on any eligible tournament entry.
              </p>
            </CardContent>
          </Card>
        </section>
      )}

      {isActiveMember && (deals ?? []).length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Partner deals</h2>
          </div>
          <Card className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="space-y-3 p-5">
              {(deals ?? []).map(deal => (
                <div key={deal.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/60 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{deal.title}</p>
                    {deal.description && <p className="text-xs text-muted-foreground">{deal.description}</p>}
                  </div>
                  {deal.cta_label && (
                    <Button size="sm" variant="outline" className="shrink-0 gap-1">
                      {deal.cta_label}
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      <div className="mx-auto max-w-4xl">
        {isActiveMember && !isLegacyMember ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="w-full" disabled={subscription?.cancel_at_period_end}>
                {subscription?.cancel_at_period_end ? 'Cancellation scheduled' : 'Cancel membership'}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancel membership?</AlertDialogTitle>
                <AlertDialogDescription>
                  You'll keep your perks and coupons until {formatDate(subscription?.current_period_end ?? '')}, then
                  membership will not renew.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my membership</AlertDialogCancel>
                <AlertDialogAction disabled={cancelling} onClick={handleCancel}>
                  {cancelling ? 'Cancelling...' : 'Yes, cancel'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : selectedTier && selectedDurationRow ? (
          <SlideToConfirm
            label={`Slide to join ${selectedTier.name} for ${formatCurrency(selectedPrice)}`}
            onConfirm={handleSubscribe}
            loading={subscribing}
          />
        ) : null}
      </div>

      <Dialog open={insufficientOpen} onOpenChange={setInsufficientOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-red-600">Insufficient Balance</DialogTitle>
          </DialogHeader>
          <div className="rounded-lg bg-red-50 p-4 text-center">
            <p className="text-sm font-medium text-red-600">You need additional funds to join this membership</p>
            <div className="mt-4 space-y-2 text-left">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Current Balance</span>
                <span className="font-semibold">{formatCurrency(walletBalance)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Required Amount</span>
                <span className="font-semibold">{formatCurrency(selectedPrice)}</span>
              </div>
              <div className="flex items-center justify-between border-t border-red-100 pt-2 text-sm">
                <span className="font-semibold">Shortfall</span>
                <span className="font-semibold text-red-600">{formatCurrency(shortfall)}</span>
              </div>
            </div>
          </div>
          <DialogFooter>
            {profile && (
              <DepositDialog
                playerId={profile.id}
                onSuccess={() => {
                  refreshBalance();
                }}
              />
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
