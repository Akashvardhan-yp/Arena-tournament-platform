import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreProducts from '@/actions/loadStoreProducts';
import loadStoreCategories from '@/actions/loadStoreCategories';
import createStoreProduct from '@/actions/createStoreProduct';
import updateStoreProduct from '@/actions/updateStoreProduct';
import setStoreProductStock from '@/actions/setStoreProductStock';
import deleteStoreProduct from '@/actions/deleteStoreProduct';
import PageHeader from '@/app/components/PageHeader';
import ProductVariantsManager from '@/app/components/admin/ProductVariantsManager';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { formatCurrency } from '@/app/lib/format';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { StoreCategory, StoreProduct } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  categoryId: '',
  name: '',
  description: '',
  imageUrl: '',
  galleryUrls: '',
  price: 0,
  originalPrice: 0,
  discountPercent: 0,
  rating: 4.5,
  stockQuantity: 0,
  isBestSeller: false,
  isNewArrival: false,
  isActive: true,
  sortOrder: 0,
};

export default function AdminStoreProducts() {
  const [products, loading, , refresh]: [StoreProduct[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadStoreProducts, [], {});
  const [categories]: [StoreCategory[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadStoreCategories,
    [],
    {},
  );
  const [create, creating] = useMutateAction(createStoreProduct);
  const [update, updating] = useMutateAction(updateStoreProduct);
  const [setStock] = useMutateAction(setStoreProductStock);
  const [remove] = useMutateAction(deleteStoreProduct);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<StoreProduct | null>(null);
  const isEdit = form.id > 0;

  const sorted = [...(products ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const openCreate = () => {
    setForm({ ...emptyForm, sortOrder: sorted.length + 1 });
    setOpen(true);
  };

  const openEdit = (p: StoreProduct) => {
    setForm({
      id: p.id,
      categoryId: p.category_id ? String(p.category_id) : '',
      name: p.name,
      description: p.description ?? '',
      imageUrl: p.image_url ?? '',
      galleryUrls: p.gallery_urls ?? '',
      price: Number(p.price),
      originalPrice: p.original_price ? Number(p.original_price) : 0,
      discountPercent: Number(p.discount_percent),
      rating: Number(p.rating),
      stockQuantity: p.stock_quantity,
      isBestSeller: p.is_best_seller,
      isNewArrival: p.is_new_arrival,
      isActive: p.is_active,
      sortOrder: p.sort_order,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || form.price <= 0) {
      toast.error('Name and a valid price are required.');
      return;
    }
    const payload = {
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      name: form.name.trim(),
      description: form.description || null,
      imageUrl: form.imageUrl || null,
      galleryUrls: form.galleryUrls || null,
      price: form.price,
      originalPrice: form.originalPrice || null,
      discountPercent: form.discountPercent,
      rating: form.rating,
      stockQuantity: form.stockQuantity,
      isBestSeller: form.isBestSeller,
      isNewArrival: form.isNewArrival,
      sortOrder: form.sortOrder,
    };
    try {
      if (isEdit) {
        await update({ id: form.id, ...payload, isActive: form.isActive, outOfStock: false });
        toast.success('Product updated.');
        setOpen(false);
      } else {
        const rows = await create(payload);
        const row = Array.isArray(rows) ? rows[0] : null;
        toast.success('Product added. You can now add variants below.');
        if (row?.id) {
          setForm(prev => ({ ...prev, id: row.id }));
        } else {
          setOpen(false);
        }
      }
      refresh();
    } catch {
      toast.error('Failed to save product.');
    }
  };

  const toggleStock = async (p: StoreProduct) => {
    try {
      await setStock({ id: p.id, outOfStock: !p.out_of_stock });
      refresh();
    } catch {
      toast.error('Failed to update stock.');
    }
  };

  const toggleActive = async (p: StoreProduct) => {
    try {
      await update({
        id: p.id,
        categoryId: p.category_id,
        name: p.name,
        description: p.description,
        imageUrl: p.image_url,
        galleryUrls: p.gallery_urls,
        price: Number(p.price),
        originalPrice: p.original_price,
        discountPercent: Number(p.discount_percent),
        rating: Number(p.rating),
        stockQuantity: p.stock_quantity,
        outOfStock: p.out_of_stock,
        isBestSeller: p.is_best_seller,
        isNewArrival: p.is_new_arrival,
        isActive: !p.is_active,
        sortOrder: p.sort_order,
      });
      refresh();
    } catch {
      toast.error('Failed to update product.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove({ id: deleteTarget.id });
      toast.success('Product deleted.');
      setDeleteTarget(null);
      refresh();
    } catch {
      toast.error('Failed to delete product. It may have existing orders.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Store Products"
        description="Manage merchandise available in the Store."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> Add Product
          </Button>
        }
      />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {sorted.map(p => (
          <Card key={p.id}>
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                <img src={p.image_url ?? '/assets/images/default.svg'} alt={p.name} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-[200px] flex-1">
                <p className="text-sm font-semibold">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {p.category_name ?? 'Uncategorized'} · {formatCurrency(p.price)}
                  {p.original_price ? <span className="ml-1 line-through">{formatCurrency(p.original_price)}</span> : null} · Stock: {p.stock_quantity}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.is_best_seller && <Badge variant="secondary">Best Seller</Badge>}
                  {p.is_new_arrival && <Badge variant="secondary">New</Badge>}
                  {p.out_of_stock && <Badge variant="destructive">Out of Stock</Badge>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Active</Label>
                <Switch checked={p.is_active} onCheckedChange={() => toggleActive(p)} />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Out of Stock</Label>
                <Switch checked={p.out_of_stock} onCheckedChange={() => toggleStock(p)} />
              </div>
              <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleteTarget(p)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {!loading && sorted.length === 0 && <p className="text-sm text-muted-foreground">No products yet.</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Product' : 'Add Product'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={form.categoryId} onValueChange={v => setForm({ ...form, categoryId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {(categories ?? []).map(c => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Image URL</Label>
              <Input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="/assets/images/default.svg" />
            </div>
            <div className="space-y-1.5">
              <Label>Gallery URLs (comma separated)</Label>
              <Input value={form.galleryUrls} onChange={e => setForm({ ...form, galleryUrls: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground">
              Base price and stock apply when this product has no variants. If you add variants below, each variant's own price and stock will be used instead.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Price (₹)</Label>
                <Input type="number" value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Original Price (₹)</Label>
                <Input type="number" value={form.originalPrice} onChange={e => setForm({ ...form, originalPrice: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Discount %</Label>
                <Input type="number" value={form.discountPercent} onChange={e => setForm({ ...form, discountPercent: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Rating (0-5)</Label>
                <Input type="number" step="0.1" value={form.rating} onChange={e => setForm({ ...form, rating: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Stock Quantity</Label>
                <Input type="number" value={form.stockQuantity} onChange={e => setForm({ ...form, stockQuantity: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Sort Order</Label>
                <Input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-6">
              <div className="flex items-center gap-2">
                <Switch checked={form.isBestSeller} onCheckedChange={v => setForm({ ...form, isBestSeller: v })} />
                <Label>Best Seller</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={form.isNewArrival} onCheckedChange={v => setForm({ ...form, isNewArrival: v })} />
                <Label>New Arrival</Label>
              </div>
            </div>

            {isEdit && (
              <>
                <div className="border-t border-border pt-4">
                  <ProductVariantsManager productId={form.id} />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            {isEdit ? (
              <>
                <Button variant="outline" onClick={() => setOpen(false)}>Done</Button>
                <Button onClick={handleSave} disabled={updating}>Save Changes</Button>
              </>
            ) : (
              <Button onClick={handleSave} disabled={creating}>Add Product</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone. Existing orders referencing this product will block deletion.</AlertDialogDescription>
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
