import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Crown, ChevronRight, Percent, Ticket, Lock } from 'lucide-react';
import { formatCurrency } from '@/app/lib/format';
import { tierGradientClass } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPlan } from '@/app/lib/types';

interface ArenaPassPromoCardProps {
  plan: ArenaPassPlan | null;
  isActiveMember: boolean;
}

// Membership promo bar, styled to match the Dashboard hero and Daily Quest
// cards exactly: same rounded-3xl, bg-brand-gradient, shadow-brand treatment,
// icon badge, and spacing rhythm. `plan` is the member's active tier when
// subscribed, otherwise the most-popular tier used to advertise membership.
export default function ArenaPassPromoCard({ plan, isActiveMember }: ArenaPassPromoCardProps) {
  if (!plan) return null;

  return (
    <Link to="/arena-pass">
      <Card
        className={`overflow-hidden rounded-3xl border-none text-white shadow-brand transition-transform hover:scale-[1.01] ${
          isActiveMember ? `bg-gradient-to-r ${tierGradientClass(plan.badge_style)}` : 'bg-brand-gradient'
        }`}
      >
        <CardContent className="flex items-center gap-4 p-5 sm:p-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20">
            <Crown className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold sm:text-base">
              {isActiveMember ? `${plan.name} - You are a member!` : 'Arena Pass - Play More. Save More.'}
            </p>
            <p className="mt-0.5 truncate text-xs text-white/85 sm:text-sm">
              {isActiveMember
                ? 'View your coupons, perks, and member tournaments.'
                : `From ${formatCurrency(plan.price)}/mo · 3 tiers · monthly, quarterly, half-yearly & yearly plans`}
            </p>
            {!isActiveMember && (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-white/90">
                <span className="inline-flex items-center gap-1">
                  <Percent className="h-3 w-3" /> Capped discounts
                </span>
                <span className="inline-flex items-center gap-1">
                  <Ticket className="h-3 w-3" /> Monthly coupons
                </span>
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Member tournaments
                </span>
              </div>
            )}
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-white/80" />
        </CardContent>
      </Card>
    </Link>
  );
}
