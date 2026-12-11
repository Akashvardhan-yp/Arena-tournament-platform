import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import loadTournamentTierEligibility from '@/actions/loadTournamentTierEligibility';
import setTournamentTierEligibility from '@/actions/setTournamentTierEligibility';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Crown } from 'lucide-react';

interface TournamentTierEligibilityPanelProps {
  tournamentId: number;
}

// Per-tier eligibility + early-access-minutes editor for a saved tournament.
// Replaces the old single arena_pass_eligible boolean with a per-tier grid so
// admins can e.g. make a tournament Elite-only, or give Pro members a shorter
// early-access window than Elite members.
export default function TournamentTierEligibilityPanel({ tournamentId }: TournamentTierEligibilityPanelProps) {
  const [rows, loading, , refresh]: [
    { plan_id: number; is_eligible: boolean; early_access_minutes: number | null; plan_name?: string; tier_key?: string }[],
    boolean,
    Error | null,
    () => Promise<void>,
  ] = useLoadAction(
    loadTournamentTierEligibility,
    [],
    { tournamentId },
  );
  const [save, saving] = useMutateAction(setTournamentTierEligibility);
  const [form, setForm] = useState<Record<number, { isEligible: boolean; earlyAccessMinutes: string }>>({});

  useEffect(() => {
    if (!rows) return;
    const next: Record<number, { isEligible: boolean; earlyAccessMinutes: string }> = {};
    for (const r of rows) {
      next[r.plan_id] = { isEligible: r.is_eligible, earlyAccessMinutes: String(r.early_access_minutes ?? 0) };
    }
    setForm(next);
  }, [rows]);

  const handleSave = async () => {
    try {
      const tiers = Object.entries(form)
        .filter(([, v]) => v.isEligible)
        .map(([planId, v]) => ({ planId: Number(planId), earlyAccessMinutes: Number(v.earlyAccessMinutes || 0) }));
      await save({ tournamentId, tiers: JSON.stringify(tiers) });
      toast.success('Tier eligibility updated.');
      refresh();
    } catch {
      toast.error('Failed to update tier eligibility.');
    }
  };

  if (loading && (rows ?? []).length === 0) {
    return <p className="text-xs text-muted-foreground">Loading tier eligibility...</p>;
  }

  return (
    <div className="rounded-lg border border-border p-3">
      <Label className="flex items-center gap-1">
        <Crown className="h-3.5 w-3.5 text-fuchsia-600" /> Per-tier eligibility & early access
      </Label>
      <div className="mt-3 space-y-2">
        {(rows ?? []).map(r => {
          const value = form[r.plan_id] ?? { isEligible: false, earlyAccessMinutes: '0' };
          return (
            <div key={r.plan_id} className="flex flex-wrap items-center gap-3">
              <label className="flex w-32 items-center gap-2 text-sm">
                <Checkbox
                  checked={value.isEligible}
                  onCheckedChange={v =>
                    setForm({ ...form, [r.plan_id]: { ...value, isEligible: !!v } })
                  }
                />
                {r.plan_name}
              </label>
              {value.isEligible && (
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    className="w-24"
                    value={value.earlyAccessMinutes}
                    onChange={e => setForm({ ...form, [r.plan_id]: { ...value, earlyAccessMinutes: e.target.value } })}
                  />
                  <span className="text-xs text-muted-foreground">min early access</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Button size="sm" variant="outline" className="mt-3" onClick={handleSave} disabled={saving}>
        Save tier eligibility
      </Button>
    </div>
  );
}
