import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllUpiSettings from '@/actions/loadAllUpiSettings';
import createUpiSetting from '@/actions/createUpiSetting';
import updateUpiSetting from '@/actions/updateUpiSetting';
import setUpiSettingActive from '@/actions/setUpiSettingActive';
import setUpiSettingPrimary from '@/actions/setUpiSettingPrimary';
import reorderUpiSetting from '@/actions/reorderUpiSetting';
import loadUpiRotationSetting from '@/actions/loadUpiRotationSetting';
import updateUpiRotationSetting from '@/actions/updateUpiRotationSetting';
import DepositModeCard from '@/app/components/admin/DepositModeCard';
import AdminPaymentGateways from '@/app/components/admin/AdminPaymentGateways';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatDateTime } from '@/app/lib/format';
import { ArrowDown, ArrowUp, Pencil, Plus, Repeat, Star } from 'lucide-react';
import { toast } from 'sonner';
import type { UpiPaymentSetting, UpiRotationSetting } from '@/app/lib/types';

const emptyForm = { id: 0, upiId: '', qrImageUrl: '', label: '', sortOrder: 0, isPrimary: false };

export default function AdminPaymentSettings() {
  const [settings, loading, , refresh]: [UpiPaymentSetting[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllUpiSettings, [], {});
  const [create, creating] = useMutateAction(createUpiSetting);
  const [update, updating] = useMutateAction(updateUpiSetting);
  const [setActive] = useMutateAction(setUpiSettingActive);
  const [setPrimary] = useMutateAction(setUpiSettingPrimary);
  const [reorder] = useMutateAction(reorderUpiSetting);

  const [rotationRows, rotationLoading, , refreshRotation]: [
    UpiRotationSetting[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadUpiRotationSetting, [], {});
  const [updateRotation, updatingRotation] = useMutateAction(updateUpiRotationSetting);

  const rotation = rotationRows?.[0] ?? null;

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const isEdit = form.id > 0;

  const sorted = [...(settings ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
  const activeCount = sorted.filter(s => s.is_active).length;
  const primaryUpi = sorted.find(s => s.is_primary && s.is_active);

  const openCreate = () => {
    setForm({ ...emptyForm, sortOrder: sorted.length + 1 });
    setOpen(true);
  };

  const openEdit = (s: UpiPaymentSetting) => {
    setForm({ id: s.id, upiId: s.upi_id, qrImageUrl: s.qr_image_url ?? '', label: s.label ?? '', sortOrder: s.sort_order, isPrimary: s.is_primary });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.upiId.trim()) {
      toast.error('UPI ID is required.');
      return;
    }
    try {
      if (isEdit) {
        await update({ id: form.id, upiId: form.upiId.trim(), qrImageUrl: form.qrImageUrl || null, label: form.label || null, sortOrder: form.sortOrder });
        if (form.isPrimary) {
          await setPrimary({ id: form.id });
        }
      } else {
        await create({ upiId: form.upiId.trim(), qrImageUrl: form.qrImageUrl || null, label: form.label || null, sortOrder: form.sortOrder });
      }
      toast.success(isEdit ? 'UPI ID updated.' : 'UPI ID added.');
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save UPI ID.');
    }
  };

  const toggleActive = async (s: UpiPaymentSetting) => {
    if (s.is_active && activeCount <= 1) {
      toast.error('At least one UPI ID must stay active to accept deposits.');
      return;
    }
    try {
      await setActive({ id: s.id, isActive: !s.is_active });
      refresh();
    } catch {
      toast.error('Failed to update status.');
    }
  };

  const makePrimary = async (s: UpiPaymentSetting) => {
    try {
      await setPrimary({ id: s.id });
      toast.success(`${s.upi_id} set as Primary.`);
      refresh();
    } catch {
      toast.error('Failed to set primary UPI ID.');
    }
  };

  const toggleRotation = async (checked: boolean) => {
    if (!rotation) return;
    if (checked === false && !primaryUpi) {
      toast.error('Mark an active UPI ID as Primary before turning rotation off.');
      return;
    }
    try {
      await updateRotation({ id: rotation.id, rotateUsage: checked });
      toast.success(checked ? 'UPI IDs will now rotate automatically.' : 'Only the Primary UPI ID will be used.');
      refreshRotation();
    } catch {
      toast.error('Failed to update rotation setting.');
    }
  };

  const move = async (s: UpiPaymentSetting, direction: -1 | 1) => {
    const idx = sorted.findIndex(x => x.id === s.id);
    const swapWith = sorted[idx + direction];
    if (!swapWith) return;
    try {
      await reorder({ id: s.id, sortOrder: swapWith.sort_order });
      await reorder({ id: swapWith.id, sortOrder: s.sort_order });
      refresh();
    } catch {
      toast.error('Failed to reorder.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-4 md:p-8">
      <PageHeader
        title="Payment Settings"
        description="Choose how players deposit, and manage the UPI collection IDs used for manual deposits."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> Add UPI ID
          </Button>
        }
      />

      <DepositModeCard />

      <Card className="mb-4 border-none bg-muted/50">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-start gap-3 text-sm text-muted-foreground">
            <Repeat className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium text-foreground">Rotate usage</p>
              <p className="text-xs">
                {rotation?.rotate_usage
                  ? 'ON - all active UPI IDs rotate automatically, balancing load by least-recently-used.'
                  : `OFF - only the Primary UPI ID is used${primaryUpi ? ` (${primaryUpi.upi_id})` : ' (none set yet)'}.`}
              </p>
            </div>
          </div>
          <Switch
            checked={!!rotation?.rotate_usage}
            disabled={rotationLoading || updatingRotation || !rotation}
            onCheckedChange={toggleRotation}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading...</p>}
          {sorted.map((s, idx) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="flex flex-col gap-0.5">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-5 w-5"
                  disabled={idx === 0}
                  onClick={() => move(s, -1)}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-5 w-5"
                  disabled={idx === sorted.length - 1}
                  onClick={() => move(s, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  {s.upi_id}
                  {s.is_primary && (
                    <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600">
                      <Star className="h-3 w-3 fill-current" /> Primary
                    </Badge>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.label || 'No label'} &middot; Updated {formatDateTime(s.updated_at)}
                  {s.updated_by ? ` by ${s.updated_by}` : ''}
                </p>
              </div>
              <Badge variant="outline" className="bg-primary/10 text-primary">
                {s.usage_count} deposits
              </Badge>
              <div className="flex items-center gap-2">
                <Switch checked={s.is_active} onCheckedChange={() => toggleActive(s)} />
                <span className="text-xs text-muted-foreground">{s.is_active ? 'Active' : 'Inactive'}</span>
              </div>
              {!s.is_primary && (
                <Button size="sm" variant="outline" disabled={!s.is_active} onClick={() => makePrimary(s)}>
                  <Star className="mr-1.5 h-3.5 w-3.5" /> Make Primary
                </Button>
              )}
              <Button size="icon" variant="outline" onClick={() => openEdit(s)}>
                <Pencil className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {sorted.length === 0 && !loading && (
            <p className="p-6 text-sm text-muted-foreground">No UPI IDs configured yet. Add one to enable deposits.</p>
          )}
        </CardContent>
      </Card>

      <AdminPaymentGateways />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit UPI ID' : 'Add UPI ID'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>UPI ID *</Label>
              <Input
                value={form.upiId}
                onChange={e => setForm(f => ({ ...f, upiId: e.target.value }))}
                placeholder="e.g. arenaleague@upi"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Optional UPI QR image URL</Label>
              <Input
                value={form.qrImageUrl}
                onChange={e => setForm(f => ({ ...f, qrImageUrl: e.target.value }))}
                placeholder="https://example.com/arena-upi-qr.png"
                inputMode="url"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Firebase Storage uploads are unavailable on Spark. Paste an existing HTTPS image URL if you need a reference image. Players still receive an amount-specific QR generated from the UPI ID above.
            </p>
            <div className="space-y-1.5">
              <Label>Label (optional)</Label>
              <Input
                value={form.label}
                onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                placeholder="e.g. Primary Collection Account"
              />
            </div>
            {isEdit && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label className="text-sm">Primary UPI ID</Label>
                  <p className="text-xs text-muted-foreground">Used for all manual deposits while rotation is off.</p>
                </div>
                <Switch
                  checked={form.isPrimary}
                  onCheckedChange={v => setForm(f => ({ ...f, isPrimary: v }))}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={creating || updating}>
              {creating || updating ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
