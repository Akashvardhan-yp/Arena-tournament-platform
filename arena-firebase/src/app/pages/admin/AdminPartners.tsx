import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPartners from '@/actions/loadAllPartners';
import createPartner from '@/actions/createPartner';
import updatePartner from '@/actions/updatePartner';
import deletePartner from '@/actions/deletePartner';
import setPartnerActive from '@/actions/setPartnerActive';
import reorderPartner from '@/actions/reorderPartner';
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
import { Pencil, Plus, Trash2, Handshake, ArrowUp, ArrowDown, ExternalLink } from 'lucide-react';
import PhotoUploadField from '@/app/components/admin/PhotoUploadField';
import { toast } from 'sonner';
import type { Partner } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  name: '',
  description: '',
  websiteUrl: '',
  logoUrl: '',
};

export default function AdminPartners() {
  const [rows, loading, , refresh] = useLoadAction(loadAllPartners, [], {});
  const partners: Partner[] = rows ?? [];
  const [create, creating] = useMutateAction(createPartner);
  const [update, updating] = useMutateAction(updatePartner);
  const [remove] = useMutateAction(deletePartner);
  const [setActive] = useMutateAction(setPartnerActive);
  const [reorder] = useMutateAction(reorderPartner);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (p: Partner) => {
    setForm({
      id: p.id,
      name: p.name,
      description: p.description ?? '',
      websiteUrl: p.website_url,
      logoUrl: p.logo_url ?? '',
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.websiteUrl) {
      toast.error('Name and website link are required.');
      return;
    }
    try {
      if (isEdit) {
        await update({
          id: form.id,
          name: form.name,
          description: form.description || null,
          websiteUrl: form.websiteUrl,
          logoUrl: form.logoUrl || null,
        });
        toast.success('Partner updated.');
      } else {
        await create({
          name: form.name,
          description: form.description || null,
          websiteUrl: form.websiteUrl,
          logoUrl: form.logoUrl || null,
          sortOrder: null,
        });
        toast.success('Partner added.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save partner.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Partner deleted.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete partner.');
    }
  };

  const handleToggleActive = async (p: Partner) => {
    try {
      await setActive({ id: p.id, isActive: !p.is_active });
      refresh();
    } catch {
      toast.error('Failed to update status.');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = partners[index + direction];
    const current = partners[index];
    if (!target || !current) return;
    try {
      await reorder({ id: current.id, sortOrder: target.sort_order });
      await reorder({ id: target.id, sortOrder: current.sort_order });
      refresh();
    } catch {
      toast.error('Failed to reorder.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Partners & Sponsorship Management"
        description="Add, edit, reorder, and manage partner and sponsor entries."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> New Partner
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading partners...</p>
      ) : (
        <div className="space-y-3">
          {partners.map((p, idx) => (
            <Card key={p.id} className={!p.is_active ? 'opacity-60' : undefined}>
              <CardContent className="flex items-start gap-3 p-4">
                {p.logo_url ? (
                  <img src={p.logo_url} alt={p.name} className="h-10 w-10 shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                    <Handshake className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{p.name}</p>
                    {!p.is_active && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        Inactive
                      </span>
                    )}
                  </div>
                  {p.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>}
                  <a
                    href={p.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    {p.website_url} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex shrink-0 flex-col items-center gap-1">
                  <Button variant="ghost" size="icon" disabled={idx === 0} onClick={() => handleMove(idx, -1)}>
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={idx === partners.length - 1}
                    onClick={() => handleMove(idx, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Switch checked={p.is_active} onCheckedChange={() => handleToggleActive(p)} />
                  <Button variant="ghost" size="icon" onClick={() => openEdit(p)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleteId(p.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {partners.length === 0 && <p className="text-sm text-muted-foreground">No partners yet.</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Partner' : 'New Partner'}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea
                rows={4}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Website Link</Label>
              <Input
                value={form.websiteUrl}
                placeholder="https://"
                onChange={e => setForm({ ...form, websiteUrl: e.target.value })}
              />
            </div>
            <PhotoUploadField
              label="Logo Photo (optional)"
              folder="partners"
              value={form.logoUrl}
              onChange={url => setForm({ ...form, logoUrl: url })}
            />
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Add Partner'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this partner?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
