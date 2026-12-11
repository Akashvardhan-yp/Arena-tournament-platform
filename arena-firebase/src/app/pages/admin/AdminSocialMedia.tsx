import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllSocialMediaAccounts from '@/actions/loadAllSocialMediaAccounts';
import createSocialMediaAccount from '@/actions/createSocialMediaAccount';
import updateSocialMediaAccount from '@/actions/updateSocialMediaAccount';
import deleteSocialMediaAccount from '@/actions/deleteSocialMediaAccount';
import setSocialMediaAccountActive from '@/actions/setSocialMediaAccountActive';
import reorderSocialMediaAccount from '@/actions/reorderSocialMediaAccount';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { Pencil, Plus, Trash2, ArrowUp, ArrowDown, ExternalLink } from 'lucide-react';
import PhotoUploadField from '@/app/components/admin/PhotoUploadField';
import { toast } from 'sonner';
import { SOCIAL_PLATFORMS, getSocialPlatformIcon } from '@/app/lib/socialPlatforms';
import type { SocialMediaAccount } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  platform: SOCIAL_PLATFORMS[0] as string,
  description: '',
  profileUrl: '',
  websiteUrl: '',
  logoUrl: '',
};

export default function AdminSocialMedia() {
  const [rows, loading, , refresh] = useLoadAction(loadAllSocialMediaAccounts, [], {});
  const accounts: SocialMediaAccount[] = rows ?? [];
  const [create, creating] = useMutateAction(createSocialMediaAccount);
  const [update, updating] = useMutateAction(updateSocialMediaAccount);
  const [remove] = useMutateAction(deleteSocialMediaAccount);
  const [setActive] = useMutateAction(setSocialMediaAccountActive);
  const [reorder] = useMutateAction(reorderSocialMediaAccount);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (a: SocialMediaAccount) => {
    setForm({
      id: a.id,
      platform: a.platform,
      description: a.description ?? '',
      profileUrl: a.profile_url,
      websiteUrl: a.website_url ?? '',
      logoUrl: a.logo_url ?? '',
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.platform || !form.profileUrl) {
      toast.error('Platform and profile link are required.');
      return;
    }
    try {
      if (isEdit) {
        await update({
          id: form.id,
          platform: form.platform,
          description: form.description || null,
          profileUrl: form.profileUrl,
          websiteUrl: form.websiteUrl || null,
          logoUrl: form.logoUrl || null,
        });
        toast.success('Social account updated.');
      } else {
        await create({
          platform: form.platform,
          description: form.description || null,
          profileUrl: form.profileUrl,
          websiteUrl: form.websiteUrl || null,
          logoUrl: form.logoUrl || null,
          sortOrder: null,
        });
        toast.success('Social account added.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save social account.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Social account deleted.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete social account.');
    }
  };

  const handleToggleActive = async (a: SocialMediaAccount) => {
    try {
      await setActive({ id: a.id, isActive: !a.is_active });
      refresh();
    } catch {
      toast.error('Failed to update status.');
    }
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const target = accounts[index + direction];
    const current = accounts[index];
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
        title="Social Media & Networks Management"
        description="Add, edit, reorder, and manage social media accounts."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> New Account
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading social accounts...</p>
      ) : (
        <div className="space-y-3">
          {accounts.map((a, idx) => {
            const Icon = getSocialPlatformIcon(a.platform);
            return (
              <Card key={a.id} className={!a.is_active ? 'opacity-60' : undefined}>
                <CardContent className="flex items-start gap-3 p-4">
                  {a.logo_url ? (
                    <img src={a.logo_url} alt={a.platform} className="h-10 w-10 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-purple-600 text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{a.platform}</p>
                      {!a.is_active && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          Inactive
                        </span>
                      )}
                    </div>
                    {a.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>
                    )}
                    <a
                      href={a.profile_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {a.profile_url} <ExternalLink className="h-3 w-3" />
                    </a>
                    {a.website_url && (
                      <a
                        href={a.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      >
                        {a.website_url} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-center gap-1">
                    <Button variant="ghost" size="icon" disabled={idx === 0} onClick={() => handleMove(idx, -1)}>
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={idx === accounts.length - 1}
                      onClick={() => handleMove(idx, 1)}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Switch checked={a.is_active} onCheckedChange={() => handleToggleActive(a)} />
                    <Button variant="ghost" size="icon" onClick={() => openEdit(a)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleteId(a.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {accounts.length === 0 && <p className="text-sm text-muted-foreground">No social accounts yet.</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Social Account' : 'New Social Account'}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select value={form.platform} onValueChange={v => setForm({ ...form, platform: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOCIAL_PLATFORMS.map(p => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Profile / Page Link</Label>
              <Input
                value={form.profileUrl}
                placeholder="https://"
                onChange={e => setForm({ ...form, profileUrl: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Website Link (optional)</Label>
              <Input
                value={form.websiteUrl}
                placeholder="https://"
                onChange={e => setForm({ ...form, websiteUrl: e.target.value })}
              />
            </div>
            <PhotoUploadField
              label="Photo (optional)"
              folder="social-media"
              value={form.logoUrl}
              onChange={url => setForm({ ...form, logoUrl: url })}
            />
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea
                rows={4}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Add Account'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this social account?</AlertDialogTitle>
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
