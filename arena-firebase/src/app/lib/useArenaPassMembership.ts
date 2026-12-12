import { useLoadAction } from '@arena/firebase-data';
import loadArenaPassPlan from '@/actions/loadArenaPassPlan';
import loadMyArenaPassSubscription from '@/actions/loadMyArenaPassSubscription';
import loadMyPassCoupons from '@/actions/loadMyPassCoupons';
import { TIER_ORDER } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPlan, ArenaPassSubscription, PassCoupon } from '@/app/lib/types';

// Central hook for Arena Pass membership state: all active tiers (Pass, Pro,
// Elite) with their duration pricing, the player's current subscription (if
// any) with its owning tier's perks/badge, and their live coupon wallet.
export function useArenaPassMembership(playerId: number | null | undefined) {
  const [planRows, planLoading, planError, refreshPlans]: [ArenaPassPlan[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadArenaPassPlan,
    [],
    {},
  );
  const [subRows, subLoading, subError, refreshSubscription]: [
    ArenaPassSubscription[],
    boolean,
    Error | null,
    () => Promise<void>,
  ] = useLoadAction(loadMyArenaPassSubscription, [], { playerId: playerId ?? null }, { enabled: !!playerId });
  const [couponRows, couponsLoading, couponError, refreshCoupons]: [PassCoupon[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMyPassCoupons, [], { playerId: playerId ?? null }, { enabled: !!playerId });

  const tiers = [...(planRows ?? [])].sort(
    (a, b) => TIER_ORDER.indexOf(a.tier_key) - TIER_ORDER.indexOf(b.tier_key),
  );
  const subscription = subRows?.[0] ?? null;
  const isActiveMember =
    !!subscription && subscription.status === 'active' && new Date(subscription.current_period_end) > new Date();
  const activeTier = isActiveMember ? (tiers.find(t => t.id === subscription?.plan_id) ?? null) : null;
  const isLegacyMember = isActiveMember && !!subscription?.is_legacy;
  const availableCoupons = (couponRows ?? []).filter(c => c.status === 'available');

  const refresh = () => {
    refreshPlans();
    refreshSubscription();
    refreshCoupons();
  };

  return {
    tiers,
    // Backwards-compatible single "plan" reference used by legacy call sites -
    // resolves to the member's active tier, otherwise the most popular tier.
    plan: activeTier ?? tiers.find(t => t.is_most_popular) ?? tiers[0] ?? null,
    activeTier,
    planLoading,
    subscription,
    isActiveMember,
    isLegacyMember,
    coupons: couponRows ?? [],
    availableCoupons,
    loading: planLoading || subLoading || couponsLoading,
    error: planError || subError || couponError,
    refresh,
  };
}
