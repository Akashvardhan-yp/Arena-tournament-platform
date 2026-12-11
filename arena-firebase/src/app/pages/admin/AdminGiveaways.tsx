import { useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadGiveaways from '@/actions/loadGiveaways';
import loadGiveawayEntries from '@/actions/loadGiveawayEntries';
import createGiveaway from '@/actions/createGiveaway';
import updateGiveaway from '@/actions/updateGiveaway';
import deleteGiveaway from '@/actions/deleteGiveaway';
import selectGiveawayWinner from '@/actions/selectGiveawayWinner';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Pencil, Plus, Trash2, Trophy, Users } from 'lucide-react';
import { toast } from 'sonner';
import { formatDateTime } from '@/app/lib/format';
import type { Giveaway } from '@/app/lib/types';

const emptyForm = { id: 0, title: '', description: '', prize: '', imageUrl: '', endsAt: '' };

export default function AdminGiveaways() {
  const user = useUser();
  const [giveaways, loading, , refresh]: [Giveaway[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadGiveaways,
    [],
    { playerId: null },
  );
  const [create, creating] = useMutateAction(createGiveaway);
  const [update, updating] = useMutateAction(updateGiveaway);
  const [remove] = useMutateAction(deleteGiveaway);
  const [selectWinner] = useMutateAction(selectGiveawayWinner);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [winnerGiveaway, setWinnerGiveaway] = useState<Giveaway | null>(null);
  const [selectedWinnerId, setSelectedWinnerId] = useState<string>('');
  const [entries, entriesLoading]: [
    { id: number; player_id: number; username: string }[],
    boolean,
    Error | null,
    () => Promise<void>,
  ] = useLoadAction(loadGiveawayEntries, [], { giveawayId: winnerGiveaway?.id ?? null }, { enabled: !!winnerGiveaway });

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (g: Giveaway) => {
    setForm({
      id: g.id,
      title: g.title,
      description: g.description ?? '',
      prize: g.prize,
      imageUrl: g.image_url ?? '',
      endsAt: g.ends_at ? g.ends_at.slice(0, 16) : '',
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.title || !form.prize || !form.endsAt) return;
    try {
      if (isEdit) {
        await update({
          id: form.id,
          title: form.title,
          description: form.description || null,
          prize: form.prize,
          imageUrl: form.imageUrl || null,
          endsAt: form.endsAt,
        });
        toast.success('Giveaway updated.');
      } else {
        await create({
          title: form.title,
          description: form.description || null,
          prize: form.prize,
          imageUrl: form.imageUrl || null,
          endsAt: form.endsAt,
          createdBy: user?.email ?? null,
        });
        toast.success('Giveaway created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save giveaway.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Giveaway deleted.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete giveaway.');
    }
  };

  const handleAnnounceWinner = async () => {
    if (!winnerGiveaway || !selectedWinnerId) return;
    try {
      await selectWinner({ id: winnerGiveaway.id, winnerPlayerId: Number(selectedWinnerId) });
      toast.success('Winner announced.');
      setWinnerGiveaway(null);
      setSelectedWinnerId('');
      refresh();
    } catch {
      toast.error('Failed to announce winner.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Giveaways Management"
        description="Create giveaways, track entries, and announce winners."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> New Giveaway
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading giveaways...</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(giveaways ?? []).map(g => (
            <Card key={g.id}>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-base">{g.title}</CardTitle>
                <StatusBadge status={g.status} />
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm font-medium text-primary">Prize: {g.prize}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Users className="h-3.5 w-3.5" /> {g.entry_count ?? 0} entries
                </p>
                <p className="text-xs text-muted-foreground">Ends {formatDateTime(g.ends_at)}</p>
                {g.status === 'ended' && g.winner_username && (
                  <p className="flex items-center gap-1 text-sm font-medium text-emerald-600">
                    <Trophy className="h-4 w-4" /> Winner: {g.winner_username}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  {g.status === 'active' && (
                    <Button size="sm" onClick={() => setWinnerGiveaway(g)}>
                      <Trophy className="mr-1.5 h-3.5 w-3.5" /> Select Winner
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" onClick={() => openEdit(g)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => setDeleteId(g.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {giveaways?.length === 0 && <p className="text-sm text-muted-foreground">No giveaways yet.</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Giveaway' : 'New Giveaway'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Prize</Label>
                <Input value={form.prize} onChange={e => setForm({ ...form, prize: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Ends At</Label>
                <Input
                  type="datetime-local"
                  value={form.endsAt}
                  onChange={e => setForm({ ...form, endsAt: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Image URL</Label>
              <Input value={form.imageUrl} onChange={e => setForm({ ...form, imageUrl: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Create Giveaway'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!winnerGiveaway} onOpenChange={o => !o && setWinnerGiveaway(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Winner - {winnerGiveaway?.title}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {entriesLoading && <p className="text-sm text-muted-foreground">Loading entries...</p>}
            {!entriesLoading && (entries ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No entries yet for this giveaway.</p>
            )}
            {!entriesLoading && (entries ?? []).length > 0 && (
              <div className="space-y-1.5">
                <Label>Winner</Label>
                <Select value={selectedWinnerId} onValueChange={setSelectedWinnerId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a participant" />
                  </SelectTrigger>
                  <SelectContent>
                    {entries.map(e => (
                      <SelectItem key={e.id} value={String(e.player_id)}>
                        {e.username}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleAnnounceWinner} disabled={!selectedWinnerId}>
              Announce Winner
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this giveaway?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">This will also remove all entries. This cannot be undone.</p>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
