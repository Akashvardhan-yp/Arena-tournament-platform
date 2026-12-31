import { useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import updateArenaPassPlan from '@/actions/updateArenaPassPlan';
import updateArenaPassPlanDuration from '@/actions/updateArenaPassPlanDuration';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { DURATION_LABELS, sortDurations, tierGradientClass } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPlan } from '@/app/lib/types';

interface AdminArenaPassPlanProps {
  plan: ArenaPassPlan;
  onSaved: () => void;
}

const BADGE_STYLES = ['gradient-amber-fuchsia', 'gradient-violet-blue', 'gradient-amber-rose'];

// Per-tier pricing + perk-toggle editor (one card per tier, with a nested
// per-duration price editor), used inside AdminArenaPass's Plan tab.
export default function AdminArenaPassPlan({ plan, onSaved }: AdminArenaPassPlanProps) {
  const [update, updating] = useMutateAction(updateArenaPassPlan);
  const [updateDuration, updatingDuration] = useMutateAction(updateArenaPassPlanDuration);
  const [values, setValues] = useState(plan);
  const [durationForm, setDurationForm] = useState<Record<number, { price: string; isActive: boolean }>>({});

  const setField = (field: keyof ArenaPassPlan, value: string | number | boolean | null) => setValues(prev => ({ ...prev, [field]: value }));

  const handleSavePlan = async () => {
    try {
      await update({
        id: values.id,
        name: values.name,
        tierKey: values.tier_key,
        isFreeTier: values.is_free_tier,
        sortOrder: values.sort_order,
        price: Number(values.price),
        billingPeriod: values.billing_period,
        discountPercent: Number(values.discount_percent),
        discountCap: Number(values.discount_cap),
        monthlyCouponCount: Number(values.monthly_coupon_count),
        monthlyCouponValue: Number(values.monthly_coupon_value),
        earlyAccessMinutes: Number(values.early_access_minutes),
        discountedEntriesPerMonth: Number(values.discounted_entries_per_month),
        badgeLabel: values.badge_label,
        badgeStyle: values.badge_style,
        isMostPopular: values.is_most_popular,
        hasExclusiveTournaments: values.has_exclusive_tournaments,
        hasLeaderboard: values.has_leaderboard,
        hasPartnerDeals: values.has_partner_deals,
        hasPriorityNotifications: values.has_priority_notifications,
        hasProfileCustomization: values.has_profile_customization,
        isActive: values.is_active,
        dailyWithdrawalCap: Number(values.daily_withdrawal_cap),
        dailyWithdrawalRequestCap: Number(values.daily_withdrawal_request_cap),
        sundaySpecialJoinCap: Number(values.sunday_special_join_cap),
      });
      toast.success(`${values.name} updated.`);
      onSaved();
    } catch {
      toast.error('Failed to update tier.');
    }
  };

  const handleSaveDuration = async (durationId: number) => {
    const form = durationForm[durationId];
    const duration = plan.durations?.find(d => d.id === durationId);
    if (!duration) return;
    try {
      await updateDuration({
        id: durationId,
        price: Number(form?.price ?? duration.price),
        isActive: form?.isActive ?? duration.is_active,
      });
      toast.success('Duration price updated.');
      onSaved();
    } catch {
      toast.error('Failed to update duration price.');
    }
  };

  const durations = sortDurations(plan.durations ?? []);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-center gap-3">
        <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r text-white ${tierGradientClass(values.badge_style)}`}>
          {values.tier_key.charAt(0).toUpperCase()}
        </span>
        <CardTitle>{plan.name}</CardTitle>
        {plan.is_most_popular && <Badge className="ml-auto">Most Popular</Badge>}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input value={values.name} onChange={e => setField('name', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Badge label</Label>
            <Input value={values.badge_label} onChange={e => setField('badge_label', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Monthly price (₹, marketing/base)</Label>
            <Input type="number" value={values.price} onChange={e => setField('price', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Badge gradient</Label>
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={values.badge_style}
              onChange={e => setField('badge_style', e.target.value)}
            >
              {BADGE_STYLES.map(s => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Discount % (marketing text)</Label>
            <Input type="number" value={values.discount_percent} onChange={e => setField('discount_percent', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Discount cap (₹, marketing text)</Label>
            <Input type="number" value={values.discount_cap} onChange={e => setField('discount_cap', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Early access (minutes)</Label>
            <Input type="number" value={values.early_access_minutes} onChange={e => setField('early_access_minutes', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Discounted entries / month</Label>
            <Input
              type="number"
              value={values.discounted_entries_per_month}
              onChange={e => setField('discounted_entries_per_month', e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Monthly coupon count</Label>
            <Input type="number" value={values.monthly_coupon_count} onChange={e => setField('monthly_coupon_count', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Monthly coupon value (₹)</Label>
            <Input type="number" value={values.monthly_coupon_value} onChange={e => setField('monthly_coupon_value', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Daily withdrawal cap (₹)</Label>
            <Input type="number" value={values.daily_withdrawal_cap} onChange={e => setField('daily_withdrawal_cap', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Daily withdrawal requests allowed</Label>
            <Input
              type="number"
              value={values.daily_withdrawal_request_cap}
              onChange={e => setField('daily_withdrawal_request_cap', e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Sunday Special joins/day (0 = unlimited)</Label>
            <Input type="number" value={values.sunday_special_join_cap} onChange={e => setField('sunday_special_join_cap', e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <Switch checked={values.is_active} onCheckedChange={v => setField('is_active', v)} />
            <Label className="text-xs">Active</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.is_most_popular} onCheckedChange={v => setField('is_most_popular', v)} />
            <Label className="text-xs">Most Popular</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.has_exclusive_tournaments} onCheckedChange={v => setField('has_exclusive_tournaments', v)} />
            <Label className="text-xs">Exclusive tournaments</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.has_leaderboard} onCheckedChange={v => setField('has_leaderboard', v)} />
            <Label className="text-xs">Leaderboard</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.has_partner_deals} onCheckedChange={v => setField('has_partner_deals', v)} />
            <Label className="text-xs">Partner deals</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.has_priority_notifications} onCheckedChange={v => setField('has_priority_notifications', v)} />
            <Label className="text-xs">Priority notifications</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={values.has_profile_customization} onCheckedChange={v => setField('has_profile_customization', v)} />
            <Label className="text-xs">Profile customization</Label>
          </div>
        </div>

        <Button onClick={handleSavePlan} disabled={updating}>
          Save tier settings
        </Button>

        <div className="space-y-2 border-t border-border/60 pt-4">
          <p className="text-sm font-semibold">Per-duration pricing</p>
          {durations.map(d => {
            const form = durationForm[d.id] ?? { price: String(d.price), isActive: d.is_active };
            return (
              <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 p-3">
                <p className="w-24 text-sm font-medium">{DURATION_LABELS[d.duration_key]}</p>
                <Input
                  type="number"
                  className="w-28"
                  value={form.price}
                  onChange={e => setDurationForm({ ...durationForm, [d.id]: { ...form, price: e.target.value } })}
                />
                <div className="flex items-center gap-2">
                  <Switch
                    checked={form.isActive}
                    onCheckedChange={v => setDurationForm({ ...durationForm, [d.id]: { ...form, isActive: v } })}
                  />
                  <Label className="text-xs">Active</Label>
                </div>
                <Button size="sm" variant="outline" onClick={() => handleSaveDuration(d.id)} disabled={updatingDuration}>
                  Save
                </Button>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
