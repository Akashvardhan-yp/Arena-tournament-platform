import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import loadAllArenaPassPerks from '@/actions/loadAllArenaPassPerks';
import updateArenaPassPerk from '@/actions/updateArenaPassPerk';
import createArenaPassPerk from '@/actions/createArenaPassPerk';
import deleteArenaPassPerk from '@/actions/deleteArenaPassPerk';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2 } from 'lucide-react';
import { TIER_ORDER } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPerk, ArenaPassPlan } from '@/app/lib/types';

interface AdminArenaPassPerksProps {
  tiers: ArenaPassPlan[];
}

const emptyForm = { planId: 0, iconKey: 'sparkles', title: '', description: '', sortOrder: 0 };

export default function AdminArenaPassPerks({ tiers }: AdminArenaPassPerksProps) {
  const [perks, loading, , refresh]: [ArenaPassPerk[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllArenaPassPerks,
    [],
    {},
  );
  const [update] = useMutateAction(updateArenaPassPerk);
  const [create, creating] = useMutateAction(createArenaPassPerk);
  const [remove] = useMutateAction(deleteArenaPassPerk);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const toggleActive = async (perk: ArenaPassPerk) => {
    try {
      await update({
        id: perk.id,
        iconKey: perk.icon_key,
        title: perk.title,
        description: perk.description,
        isActive: !perk.is_active,
        sortOrder: perk.sort_order,
      });
      refresh();
    } catch {
      toast.error('Failed to update perk.');
    }
  };

  const handleDelete = async (perk: ArenaPassPerk) => {
    try {
      await remove({ id: perk.id });
      toast.success('Perk removed.');
      refresh();
    } catch {
      toast.error('Failed to delete perk.');
    }
  };

  const openCreate = () => {
    setForm({ ...emptyForm, planId: tiers[0]?.id ?? 0 });
    setOpen(true);
  };

  const handleCreate = async () => {
    if (!form.title.trim() || !form.planId) {
      toast.error('Tier and title are required.');
      return;
    }
    try {
      await create({
        planId: form.planId,
        iconKey: form.iconKey,
        title: form.title.trim(),
        description: form.description || null,
        sortOrder: form.sortOrder,
      });
      toast.success('Perk added.');
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to add perk.');
    }
  };

  const sortedTiers = [...tiers].sort((a, b) => TIER_ORDER.indexOf(a.tier_key) - TIER_ORDER.indexOf(b.tier_key));

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add Perk
        </Button>
      </div>
      {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {sortedTiers.map(tier => (
        <div key={tier.id} className="space-y-2">
          <p className="text-sm font-semibold">{tier.name}</p>
          {(perks ?? [])
            .filter(p => p.plan_id === tier.id)
            .map(perk => (
              <Card key={perk.id}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{perk.title}</p>
                    <p className="text-xs text-muted-foreground">{perk.description}</p>
                  </div>
                  <Label className="text-xs text-muted-foreground">Active</Label>
                  <Switch checked={perk.is_active} onCheckedChange={() => toggleActive(perk)} />
                  <Button variant="ghost" size="icon" className="text-red-500" onClick={() => handleDelete(perk)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          {(perks ?? []).filter(p => p.plan_id === tier.id).length === 0 && (
            <p className="text-xs text-muted-foreground">No perks for this tier yet.</p>
          )}
        </div>
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Perk</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Tier</Label>
              <Select value={String(form.planId)} onValueChange={v => setForm({ ...form, planId: Number(v) })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sortedTiers.map(t => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Icon key</Label>
              <Input value={form.iconKey} onChange={e => setForm({ ...form, iconKey: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Sort order</Label>
              <Input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleCreate} disabled={creating}>
              Add Perk
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
