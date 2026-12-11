import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import loadAllArenaPassPartnerDeals from '@/actions/loadAllArenaPassPartnerDeals';
import createArenaPassPartnerDeal from '@/actions/createArenaPassPartnerDeal';
import updateArenaPassPartnerDeal from '@/actions/updateArenaPassPartnerDeal';
import deleteArenaPassPartnerDeal from '@/actions/deleteArenaPassPartnerDeal';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { TIER_ORDER } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPartnerDeal, ArenaPassPlan } from '@/app/lib/types';

interface AdminArenaPassDealsProps {
  tiers: ArenaPassPlan[];
}

const emptyDeal = {
  id: 0,
  title: '',
  description: '',
  category: '',
  logoUrl: '',
  ctaLabel: '',
  ctaUrl: '',
  sortOrder: 0,
  eligiblePlanIds: [] as number[],
};

export default function AdminArenaPassDeals({ tiers }: AdminArenaPassDealsProps) {
  const [deals, loading, , refresh]: [ArenaPassPartnerDeal[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllArenaPassPartnerDeals, [], {});
  const [create, creating] = useMutateAction(createArenaPassPartnerDeal);
  const [update, updating] = useMutateAction(updateArenaPassPartnerDeal);
  const [remove] = useMutateAction(deleteArenaPassPartnerDeal);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyDeal);
  const [deleteTarget, setDeleteTarget] = useState<ArenaPassPartnerDeal | null>(null);
  const isEdit = form.id > 0;

  const sortedTiers = [...tiers].sort((a, b) => TIER_ORDER.indexOf(a.tier_key) - TIER_ORDER.indexOf(b.tier_key));

  const openCreate = () => {
    setForm({ ...emptyDeal, sortOrder: (deals?.length ?? 0) + 1, eligiblePlanIds: tiers.map(t => t.id) });
    setOpen(true);
  };

  const openEdit = (d: ArenaPassPartnerDeal) => {
    setForm({
      id: d.id,
      title: d.title,
      description: d.description ?? '',
      category: d.category ?? '',
      logoUrl: d.logo_url ?? '',
      ctaLabel: d.cta_label ?? '',
      ctaUrl: d.cta_url ?? '',
      sortOrder: d.sort_order,
      eligiblePlanIds: d.eligible_plan_ids ?? [],
    });
    setOpen(true);
  };

  const toggleTier = (planId: number) => {
    setForm(prev => ({
      ...prev,
      eligiblePlanIds: prev.eligiblePlanIds.includes(planId)
        ? prev.eligiblePlanIds.filter(id => id !== planId)
        : [...prev.eligiblePlanIds, planId],
    }));
  };

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error('Title is required.');
      return;
    }
    if (form.eligiblePlanIds.length === 0) {
      toast.error('Select at least one eligible tier.');
      return;
    }
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description || null,
        category: form.category || null,
        logoUrl: form.logoUrl || null,
        ctaLabel: form.ctaLabel || null,
        ctaUrl: form.ctaUrl || null,
        sortOrder: form.sortOrder,
        eligiblePlanIds: form.eligiblePlanIds,
      };
      if (isEdit) {
        await update({ id: form.id, ...payload, isActive: deals?.find(d => d.id === form.id)?.is_active ?? true });
      } else {
        await create(payload);
      }
      toast.success(isEdit ? 'Deal updated.' : 'Deal added.');
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save deal.');
    }
  };

  const toggleActive = async (d: ArenaPassPartnerDeal) => {
    try {
      await update({
        id: d.id,
        title: d.title,
        description: d.description,
        category: d.category,
        logoUrl: d.logo_url,
        ctaLabel: d.cta_label,
        ctaUrl: d.cta_url ?? null,
        sortOrder: d.sort_order,
        isActive: !d.is_active,
        eligiblePlanIds: d.eligible_plan_ids ?? [],
      });
      refresh();
    } catch {
      toast.error('Failed to update deal.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove({ id: deleteTarget.id });
      toast.success('Deal deleted.');
      setDeleteTarget(null);
      refresh();
    } catch {
      toast.error('Failed to delete deal.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add Deal
        </Button>
      </div>
      {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {(deals ?? []).map(d => (
        <Card key={d.id}>
          <CardContent className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-[160px] flex-1">
              <p className="text-sm font-semibold">{d.title}</p>
              <p className="text-xs text-muted-foreground">
                {d.category} ·{' '}
                {sortedTiers
                  .filter(t => (d.eligible_plan_ids ?? []).includes(t.id))
                  .map(t => t.name)
                  .join(', ') || 'No tiers'}
              </p>
            </div>
            <Label className="text-xs text-muted-foreground">Active</Label>
            <Switch checked={d.is_active} onCheckedChange={() => toggleActive(d)} />
            <Button variant="ghost" size="icon" onClick={() => openEdit(d)}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleteTarget(d)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      ))}
      {!loading && (deals ?? []).length === 0 && <p className="text-sm text-muted-foreground">No partner deals yet.</p>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Deal' : 'Add Deal'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Logo URL</Label>
                <Input value={form.logoUrl} onChange={e => setForm({ ...form, logoUrl: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>CTA label</Label>
                <Input value={form.ctaLabel} onChange={e => setForm({ ...form, ctaLabel: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>CTA URL</Label>
                <Input value={form.ctaUrl} onChange={e => setForm({ ...form, ctaUrl: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Sort order</Label>
              <Input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <Label>Eligible tiers</Label>
              <div className="flex flex-wrap gap-3">
                {sortedTiers.map(t => (
                  <label key={t.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.eligiblePlanIds.includes(t.id)} onCheckedChange={() => toggleTier(t.id)} />
                    {t.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Add Deal'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.title}?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
