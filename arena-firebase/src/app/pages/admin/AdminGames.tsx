import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllGames from '@/actions/loadAllGames';
import createGame from '@/actions/createGame';
import updateGame from '@/actions/updateGame';
import deleteGame from '@/actions/deleteGame';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Game } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  name: '',
  slug: '',
  iconUrl: '',
  bannerUrl: '',
  description: '',
  isActive: true,
  sortOrder: 0,
};

export default function AdminGames() {
  const [games, loading, , refresh]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllGames,
    [],
    {},
  );
  const [create, creating] = useMutateAction(createGame);
  const [update, updating] = useMutateAction(updateGame);
  const [remove] = useMutateAction(deleteGame);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (g: Game) => {
    setForm({
      id: g.id,
      name: g.name,
      slug: g.slug,
      iconUrl: g.icon_url ?? '',
      bannerUrl: g.banner_url ?? '',
      description: g.description ?? '',
      isActive: g.is_active,
      sortOrder: g.sort_order,
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.slug) return;
    try {
      if (isEdit) {
        await update({
          id: form.id,
          name: form.name,
          slug: form.slug,
          iconUrl: form.iconUrl || null,
          bannerUrl: form.bannerUrl || null,
          description: form.description || null,
          isActive: form.isActive,
          sortOrder: form.sortOrder,
        });
        toast.success('Game updated.');
      } else {
        await create({
          name: form.name,
          slug: form.slug,
          iconUrl: form.iconUrl || null,
          bannerUrl: form.bannerUrl || null,
          description: form.description || null,
          sortOrder: form.sortOrder,
        });
        toast.success('Game created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save game.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Game removed.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete game.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Games Management"
        description="Add, edit, or remove games available on the platform."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Game
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading games...</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(games ?? []).map(g => (
            <Card key={g.id}>
              <CardContent className="flex items-center gap-3 p-4">
                <img src={g.icon_url || '/assets/images/default.svg'} className="h-10 w-10 rounded-lg object-cover" alt="" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{g.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{g.slug}</p>
                </div>
                {!g.is_active && (
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Inactive</span>
                )}
                <Button variant="ghost" size="icon" onClick={() => openEdit(g)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(g.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Game' : 'Add Game'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Slug</Label>
                <Input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Icon URL</Label>
                <Input value={form.iconUrl} onChange={e => setForm({ ...form, iconUrl: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Banner URL</Label>
                <Input value={form.bannerUrl} onChange={e => setForm({ ...form, bannerUrl: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <Label>Sort Order</Label>
                <Input
                  type="number"
                  className="w-24"
                  value={form.sortOrder}
                  onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })}
                />
              </div>
              {isEdit && (
                <div className="flex items-center gap-2">
                  <Label>Active</Label>
                  <Switch checked={form.isActive} onCheckedChange={v => setForm({ ...form, isActive: v })} />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Create Game'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this game?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            This will also delete all tournaments linked to this game. This action cannot be undone.
          </p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
