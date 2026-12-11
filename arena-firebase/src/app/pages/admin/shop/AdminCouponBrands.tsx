import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadCouponBrands from '@/actions/loadCouponBrands';
import createCouponBrand from '@/actions/createCouponBrand';
import updateCouponBrand from '@/actions/updateCouponBrand';
import setCouponBrandStock from '@/actions/setCouponBrandStock';
import setCouponBrandActive from '@/actions/setCouponBrandActive';
import deleteCouponBrand from '@/actions/deleteCouponBrand';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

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
import { toast } from 'sonner';
import type { CouponBrand } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  name: '',
  logoUrl: '',
  discountPercent: 10,
  coinsPerTenRupees: 999,
  minAmount: 10,
  maxAmount: 5000,
  sortOrder: 0,
};

export default function AdminCouponBrands() {
  const [brands, loading, , refresh]: [CouponBrand[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadCouponBrands,
    [],
    {},
  );
  const [create, creating] = useMutateAction(createCouponBrand);
  const [update, updating] = useMutateAction(updateCouponBrand);
  const [setStock] = useMutateAction(setCouponBrandStock);
  const [setActive] = useMutateAction(setCouponBrandActive);
  const [remove] = useMutateAction(deleteCouponBrand);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<CouponBrand | null>(null);
  const isEdit = form.id > 0;

  const sorted = [...(brands ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const openCreate = () => {
    setForm({ ...emptyForm, sortOrder: sorted.length + 1 });
    setOpen(true);
  };

  const openEdit = (b: CouponBrand) => {
    setForm({
      id: b.id,
      name: b.name,
      logoUrl: b.logo_url ?? '',
      discountPercent: Number(b.discount_percent),
      coinsPerTenRupees: b.coins_per_ten_rupees,
      minAmount: Number(b.min_amount),
      maxAmount: Number(b.max_amount),
      sortOrder: b.sort_order,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Brand name is required.');
      return;
    }
    try {
      if (isEdit) {
        await update({
          id: form.id,
          name: form.name.trim(),
          logoUrl: form.logoUrl || null,
          discountPercent: form.discountPercent,
          coinsPerTenRupees: form.coinsPerTenRupees,
          minAmount: form.minAmount,
          maxAmount: form.maxAmount,
          isActive: brands?.find(b => b.id === form.id)?.is_active ?? true,
          sortOrder: form.sortOrder,
        });
      } else {
        await create({
          name: form.name.trim(),
          logoUrl: form.logoUrl || null,
          discountPercent: form.discountPercent,
          coinsPerTenRupees: form.coinsPerTenRupees,
          minAmount: form.minAmount,
          maxAmount: form.maxAmount,
          sortOrder: form.sortOrder,
        });
      }
      toast.success(isEdit ? 'Brand updated.' : 'Brand added.');
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save brand.');
    }
  };

  const toggleActive = async (b: CouponBrand) => {
    try {
      await setActive({ id: b.id, isActive: !b.is_active });
      refresh();
    } catch {
      toast.error('Failed to update brand.');
    }
  };

  const toggleStock = async (b: CouponBrand) => {
    try {
      await setStock({ id: b.id, inStock: !b.in_stock });
      refresh();
    } catch {
      toast.error('Failed to update stock.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove({ id: deleteTarget.id });
      toast.success('Brand deleted.');
      setDeleteTarget(null);
      refresh();
    } catch {
      toast.error('Failed to delete brand. It may have existing orders.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Coupon Brands"
        description="Manage brands available in the Coupons shop."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> Add Brand
          </Button>
        }
      />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {sorted.map(b => (
          <Card key={b.id}>
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                <img src={b.logo_url ?? '/assets/images/default.svg'} alt={b.name} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-[160px] flex-1">
                <p className="text-sm font-semibold">{b.name}</p>
                <p className="text-xs text-muted-foreground">
                  {b.discount_percent}% off · {b.coins_per_ten_rupees} coins/₹10 · ₹{b.min_amount}-₹{b.max_amount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Active</Label>
                <Switch checked={b.is_active} onCheckedChange={() => toggleActive(b)} />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">In stock</Label>
                <Switch checked={b.in_stock} onCheckedChange={() => toggleStock(b)} />
              </div>
              <Button variant="ghost" size="icon" onClick={() => openEdit(b)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleteTarget(b)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {!loading && sorted.length === 0 && <p className="text-sm text-muted-foreground">No brands yet.</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Brand' : 'Add Brand'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Logo URL</Label>
              <Input value={form.logoUrl} onChange={e => setForm({ ...form, logoUrl: e.target.value })} placeholder="/assets/images/default.svg" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Discount %</Label>
                <Input type="number" value={form.discountPercent} onChange={e => setForm({ ...form, discountPercent: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Coins per ₹10</Label>
                <Input type="number" value={form.coinsPerTenRupees} onChange={e => setForm({ ...form, coinsPerTenRupees: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Min Amount</Label>
                <Input type="number" value={form.minAmount} onChange={e => setForm({ ...form, minAmount: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Max Amount</Label>
                <Input type="number" value={form.maxAmount} onChange={e => setForm({ ...form, maxAmount: Number(e.target.value) })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Sort Order</Label>
              <Input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Add Brand'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone. Existing orders referencing this brand will block deletion.</AlertDialogDescription>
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
