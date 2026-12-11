import { Crown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { tierGradientClass } from '@/app/lib/arenaPassTiers';

interface ArenaPassBadgeProps {
  className?: string;
  size?: 'xs' | 'sm';
  label?: string;
  badgeStyle?: string | null;
}

// Tier-aware membership badge shown next to a member's name across the app
// (profile, leaderboard, tournament participants, match results, community).
// Falls back to the generic "Arena Pass" label/gradient when tier info isn't
// available (e.g. call sites that only know "is a member", not which tier).
export default function ArenaPassBadge({ className, size = 'sm', label = 'Arena Pass', badgeStyle }: ArenaPassBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r font-semibold text-white',
        tierGradientClass(badgeStyle),
        size === 'xs' ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]',
        className,
      )}
    >
      <Crown className={size === 'xs' ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      {label}
    </span>
  );
}
