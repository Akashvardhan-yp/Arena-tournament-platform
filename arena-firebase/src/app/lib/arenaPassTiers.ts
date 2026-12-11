import type { ArenaPassDurationKey, ArenaPassPlan, ArenaPassPlanDuration, ArenaPassTierKey } from '@/app/lib/types';

// Shared display metadata for membership tiers and durations. Pricing itself
// always comes from the database (arena_pass_plans / arena_pass_plan_durations)
// so admins can fully control it without a code change - these are only
// labels/ordering used across the player and admin UI.

export const DURATION_ORDER: ArenaPassDurationKey[] = ['monthly', '3_months', '6_months', 'yearly'];

export const DURATION_LABELS: Record<ArenaPassDurationKey, string> = {
  monthly: 'Monthly',
  '3_months': '3 Months',
  '6_months': '6 Months',
  yearly: 'Yearly',
};

export const TIER_ORDER: ArenaPassTierKey[] = ['normal', 'pass', 'pro', 'elite'];

export const TIER_GRADIENTS: Record<string, string> = {
  'gradient-amber-fuchsia': 'from-amber-400 to-fuchsia-600',
  'gradient-violet-blue': 'from-violet-500 to-blue-600',
  'gradient-amber-rose': 'from-amber-400 to-rose-600',
  'gradient-slate-zinc': 'from-slate-400 to-zinc-600',
};

export function tierGradientClass(badgeStyle: string | null | undefined): string {
  return TIER_GRADIENTS[badgeStyle ?? ''] ?? TIER_GRADIENTS['gradient-amber-fuchsia'];
}

export function sortDurations(durations: ArenaPassPlanDuration[]): ArenaPassPlanDuration[] {
  return [...durations].sort((a, b) => DURATION_ORDER.indexOf(a.duration_key) - DURATION_ORDER.indexOf(b.duration_key));
}

export function findDuration(
  durations: ArenaPassPlanDuration[] | undefined,
  key: ArenaPassDurationKey,
): ArenaPassPlanDuration | undefined {
  return (durations ?? []).find(d => d.duration_key === key);
}

// Savings vs. paying the monthly price every month for the same number of months.
export function savingsVsMonthly(plan: ArenaPassPlan, duration: ArenaPassPlanDuration): number {
  const monthly = findDuration(plan.durations, 'monthly');
  if (!monthly) return 0;
  const equivalentMonthlyCost = Number(monthly.price) * duration.duration_months;
  return Math.max(Math.round(equivalentMonthlyCost - Number(duration.price)), 0);
}

export function groupPlansByTier(plans: ArenaPassPlan[]): ArenaPassPlan[] {
  return [...plans].sort((a, b) => TIER_ORDER.indexOf(a.tier_key) - TIER_ORDER.indexOf(b.tier_key));
}

export function tierLabel(tierKey: string | null | undefined): string {
  switch (tierKey) {
    case 'pass':
      return 'Normal / Basic Pass';
    case 'pro':
      return 'Pro Pass';
    case 'elite':
      return 'Elite Pass';
    default:
      return 'Normal';
  }
}
