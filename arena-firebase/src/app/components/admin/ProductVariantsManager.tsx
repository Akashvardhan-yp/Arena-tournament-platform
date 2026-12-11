import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreProductVariants from '@/actions/loadStoreProductVariants';
import createStoreProductVariant from '@/actions/createStoreProductVariant';
import updateStoreProductVariant from '@/actions/updateStoreProductVariant';
import deleteStoreProductVariant from '@/actions/deleteStoreProductVariant';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent } from '@/components/ui/card';
import { formatCurrency } from '@/app/lib/format';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreProductVariant } from '@/app/lib/types';

const emptyVariant = { name: '', options: '', price: 0, stockQuantity: 0, isActive: true };

export default function ProductVariantsManager({ productId }: { productId: number }) {
  const [variants, , , refresh]: [StoreProductVariant[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadStoreProductVariants,
    [],
    { productId },
    { enabled: productId > 0 },
  );
  const [create, creating] = useMutateAction(createStoreProductVariant);
  const [update] = useMutateAction(updateStoreProductVariant);
  const [remove] = useMutateAction(deleteStoreProductVariant);

  const [form, setForm] = useState(emptyVariant);
  const sorted = [...(variants ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const handleAdd = async () => {
    if (!form.name.trim() || form.price <= 0) {
      toast.error('Variant name and a valid price are required.');
      return;
    }
    try {
      await create({
        productId,
        name: form.name.trim(),
        options: form.options.trim() || null,
        price: form.price,
        stockQuantity: form.stockQuantity,
        isActive: form.isActive,
        sortOrder: sorted.length + 1,
      });
      setForm(emptyVariant);
      refresh();
    } catch {
      toast.error('Failed to add variant.');
    }
  };

  const handleUpdate = async (v: StoreProductVariant, patch: Partial<StoreProductVariant>) => {
    try {
      await update({
        id: v.id,
        name: patch.name ?? v.name,
        options: patch.options ?? v.options,
        price: patch.price ?? v.price,
        stockQuantity: patch.stock_quantity ?? v.stock_quantity,
        isActive: patch.is_active ?? v.is_active,
        sortOrder: patch.sort_order ?? v.sort_order,
      });
      refresh();
    } catch {
      toast.error('Failed to update variant.');
    }
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const target = sorted[index + dir];
    const current = sorted[index];
    if (!target) return;
    await Promise.all([
      handleUpdate(current, { sort_order: target.sort_order }),
      handleUpdate(target, { sort_order: current.sort_order }),
    ]);
  };

  const handleRemove = async (v: StoreProductVariant) => {
    try {
      await remove({ id: v.id });
      refresh();
      toast.success('Variant removed.');
    } catch {
      toast.error('Failed to remove variant.');
    }
  };

  return (
    <div className="space-y-3">
      <Label>Variants (e.g. Size, Color) — optional</Label>
      <p className="text-xs text-muted-foreground">Leave empty for a single-SKU product using the fields above.</p>

      <div className="space-y-2">
        {sorted.map((v, i) => (
          <Card key={v.id}>
            <CardContent className="flex flex-wrap items-center gap-2 p-3">
              <div className="min-w-[140px] flex-1">
                <Input
                  defaultValue={v.name}
                  placeholder="Variant name e.g. Large"
                  onBlur={e => e.target.value !== v.name && handleUpdate(v, { name: e.target.value })}
                />
              </div>
              <div className="min-w-[140px] flex-1">
                <Input
                  defaultValue={v.options ?? ''}
                  placeholder="Options e.g. Size: L, Color: Red"
                  onBlur={e => e.target.value !== (v.options ?? '') && handleUpdate(v, { options: e.target.value })}
                />
              </div>
              <div className="w-24">
                <Input
                  type="number"
                  defaultValue={Number(v.price)}
                  placeholder="Price"
                  onBlur={e => Number(e.target.value) !== Number(v.price) && handleUpdate(v, { price: Number(e.target.value) })}
                />
              </div>
              <div className="w-20">
                <Input
                  type="number"
                  defaultValue={v.stock_quantity}
                  placeholder="Stock"
                  onBlur={e => Number(e.target.value) !== v.stock_quantity && handleUpdate(v, { stock_quantity: Number(e.target.value) })}
                />
              </div>
              <div className="flex items-center gap-1">
                <Switch checked={v.is_active} onCheckedChange={val => handleUpdate(v, { is_active: val })} />
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleMove(i, -1)} disabled={i === 0}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleMove(i, 1)} disabled={i === sorted.length - 1}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleRemove(v)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <p className="w-full text-xs text-muted-foreground">{formatCurrency(v.price)} · {v.stock_quantity} in stock</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-2 p-3">
          <div className="min-w-[140px] flex-1 space-y-1">
            <Label className="text-xs">Name</Label>
            <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Medium" />
          </div>
          <div className="min-w-[140px] flex-1 space-y-1">
            <Label className="text-xs">Options</Label>
            <Input value={form.options} onChange={e => setForm({ ...form, options: e.target.value })} placeholder="Size: M, Color: Blue" />
          </div>
          <div className="w-24 space-y-1">
            <Label className="text-xs">Price</Label>
            <Input type="number" value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })} />
          </div>
          <div className="w-20 space-y-1">
            <Label className="text-xs">Stock</Label>
            <Input type="number" value={form.stockQuantity} onChange={e => setForm({ ...form, stockQuantity: Number(e.target.value) })} />
          </div>
          <Button size="sm" onClick={handleAdd} disabled={creating}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Add
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
