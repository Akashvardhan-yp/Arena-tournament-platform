import type { ArenaPassTierKey, Tournament } from '@/app/lib/types';
import { tierLabel } from '@/app/lib/arenaPassTiers';

// Tier rank used to check "Pro Pass & Elite Pass only" style rules.
const TIER_RANK: Record<ArenaPassTierKey, number> = { normal: 0, pass: 1, pro: 2, elite: 3 };

function isProOrElite(tierKey: ArenaPassTierKey): boolean {
  return TIER_RANK[tierKey] >= TIER_RANK.pro;
}

function isClashSquadOrLoneWolf(modeName: string | null | undefined): boolean {
  const name = (modeName ?? '').toLowerCase();
  return name.includes('clash squad') || name.includes('lone wolf');
}

function isBattleRoyaleSolo(modeName: string | null | undefined, teamSize: number | null | undefined): boolean {
  const name = (modeName ?? '').toLowerCase();
  return name.includes('battle royale') && Number(teamSize ?? 1) === 1;
}

export interface EligibilityContext {
  tierKey: ArenaPassTierKey;
  isApprovedCreator: boolean;
}

// Server-side booking actions enforce the authoritative version of these
// same rules; this mirrors them for instant, friendly UI feedback (disabled
// Join button + reason) without waiting on a round trip.
export function getCategoryIneligibilityReason(
  tournament: Pick<Tournament, 'category' | 'mode_name' | 'team_size' | 'start_time'>,
  ctx: EligibilityContext,
): string | null {
  switch (tournament.category) {
    case 'saturday_special': {
      const startsOnSaturday = tournament.start_time ? new Date(tournament.start_time).getDay() === 6 : true;
      if (!startsOnSaturday) return 'Saturday Special is only available on Saturdays.';
      return null;
    }
    case 'sunday_special':
      if (!isBattleRoyaleSolo(tournament.mode_name, tournament.team_size)) {
        return 'Sunday Special is only available for Battle Royale Solo.';
      }
      return null;
    case 'premium':
      // Any paid membership tier (Normal/Basic, Pro, or Elite Pass).
      if (ctx.tierKey === 'normal') return 'Premium matches require an active Arena Pass membership.';
      return null;
    case 'challenger':
      if (!isClashSquadOrLoneWolf(tournament.mode_name)) {
        return 'Challenger matches are only available for Clash Squad and Lone Wolf.';
      }
      if (!isProOrElite(ctx.tierKey)) return 'Challenger matches require Pro Pass or Elite Pass.';
      return null;
    case 'elite':
      if (ctx.tierKey !== 'elite') return 'Elite matches require an active Elite Pass.';
      return null;
    case 'creator':
      if (!ctx.isApprovedCreator) return 'Creator matches are only open to approved creators.';
      return null;
    default:
      return null;
  }
}

export function categoryLabel(category: string | null | undefined): string {
  switch (category) {
    case 'saturday_special':
      return 'Saturday Special';
    case 'sunday_special':
      return 'Sunday Special';
    case 'premium':
      return 'Premium';
    case 'challenger':
      return 'Challenger';
    case 'elite':
      return 'Elite';
    case 'creator':
      return 'Creator';
    default:
      return 'Regular';
  }
}

export { tierLabel };
