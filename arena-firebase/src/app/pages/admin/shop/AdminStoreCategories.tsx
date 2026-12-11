import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadStoreCategories from '@/actions/loadStoreCategories';
import createStoreCategory from '@/actions/createStoreCategory';
import updateStoreCategory from '@/actions/updateStoreCategory';
import deleteStoreCategory from '@/actions/deleteStoreCategory';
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
import type { StoreCategory } from '@/app/lib/types';

const slugify = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const emptyForm = { id: 0, name: '', slug: '', imageUrl: '', sortOrder: 0, isActive: true };

export default function AdminStoreCategories() {
  const [categories, loading, , refresh]: [StoreCategory[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadStoreCategories, [], {});
  const [create, creating] = useMutateAction(createStoreCategory);
  const [update, updating] = useMutateAction(updateStoreCategory);
  const [remove] = useMutateAction(deleteStoreCategory);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<StoreCategory | null>(null);
  const isEdit = form.id > 0;

  const sorted = [...(categories ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

  const openCreate = () => {
    setForm({ ...emptyForm, sortOrder: sorted.length + 1 });
    setOpen(true);
  };

  const openEdit = (c: StoreCategory) => {
    setForm({ id: c.id, name: c.name, slug: c.slug, imageUrl: c.image_url ?? '', sortOrder: c.sort_order, isActive: c.is_active });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Category name is required.');
      return;
    }
    const slug = form.slug.trim() || slugify(form.name);
    try {
      if (isEdit) {
        await update({ id: form.id, name: form.name.trim(), slug, imageUrl: form.imageUrl || null, sortOrder: form.sortOrder, isActive: form.isActive });
      } else {
        await create({ name: form.name.trim(), slug, imageUrl: form.imageUrl || null, sortOrder: form.sortOrder });
      }
      toast.success(isEdit ? 'Category updated.' : 'Category added.');
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save category.');
    }
  };

  const toggleActive = async (c: StoreCategory) => {
    try {
      await update({ id: c.id, name: c.name, slug: c.slug, imageUrl: c.image_url, sortOrder: c.sort_order, isActive: !c.is_active });
      refresh();
    } catch {
      toast.error('Failed to update category.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await remove({ id: deleteTarget.id });
      toast.success('Category deleted.');
      setDeleteTarget(null);
      refresh();
    } catch {
      toast.error('Failed to delete category. It may have existing products.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="Store Categories"
        description="Manage product categories shown in the Store."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" /> Add Category
          </Button>
        }
      />

      <div className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {sorted.map(c => (
          <Card key={c.id}>
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                <img src={c.image_url ?? '/assets/images/default.svg'} alt={c.name} className="h-full w-full object-cover" />
              </div>
              <div className="min-w-[160px] flex-1">
                <p className="text-sm font-semibold">{c.name}</p>
                <p className="text-xs text-muted-foreground">/{c.slug}</p>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-muted-foreground">Active</Label>
                <Switch checked={c.is_active} onCheckedChange={() => toggleActive(c)} />
              </div>
              <Button variant="ghost" size="icon" onClick={() => openEdit(c)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleteTarget(c)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </CardContent>
          </Card>
        ))}
        {!loading && sorted.length === 0 && <p className="text-sm text-muted-foreground">No categories yet.</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Category' : 'Add Category'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Slug (optional)</Label>
              <Input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} placeholder={slugify(form.name) || 'auto-generated'} />
            </div>
            <div className="space-y-1.5">
              <Label>Image URL</Label>
              <Input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} placeholder="/assets/images/default.svg" />
            </div>
            <div className="space-y-1.5">
              <Label>Sort Order</Label>
              <Input type="number" value={form.sortOrder} onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSave} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Add Category'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone. Existing products referencing this category will block deletion.</AlertDialogDescription>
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
