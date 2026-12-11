import { useMemo, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllGameModes from '@/actions/loadAllGameModes';
import loadAllGames from '@/actions/loadAllGames';
import createGameMode from '@/actions/createGameMode';
import updateGameMode from '@/actions/updateGameMode';
import deleteGameMode from '@/actions/deleteGameMode';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Game, GameMode } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  gameId: '',
  name: '',
  iconUrl: '',
  teamSize: '1',
  sortOrder: 0,
  isActive: true,
};

export default function AdminGameModes() {
  const [gameFilter, setGameFilter] = useState('all');

  const [modes, loading, , refresh]: [GameMode[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllGameModes,
    [],
    { gameId: gameFilter === 'all' ? null : gameFilter },
  );
  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadAllGames, [], {});
  const [create, creating] = useMutateAction(createGameMode);
  const [update, updating] = useMutateAction(updateGameMode);
  const [remove] = useMutateAction(deleteGameMode);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const isEdit = form.id > 0;

  const groupedByGame = useMemo(() => {
    const groups = new Map<string, GameMode[]>();
    (modes ?? []).forEach(m => {
      const key = m.game_name ?? 'Unknown Game';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(m);
    });
    return Array.from(groups.entries());
  }, [modes]);

  const openCreate = () => {
    setForm({ ...emptyForm, gameId: gameFilter !== 'all' ? gameFilter : '' });
    setOpen(true);
  };

  const openEdit = (m: GameMode) => {
    setForm({
      id: m.id,
      gameId: String(m.game_id),
      name: m.name,
      iconUrl: m.icon_url ?? '',
      teamSize: String(m.team_size),
      sortOrder: m.sort_order,
      isActive: m.is_active,
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.name || !form.teamSize || !form.gameId) return;
    const payload = {
      gameId: form.gameId,
      name: form.name,
      iconUrl: form.iconUrl || null,
      teamSize: form.teamSize,
      sortOrder: form.sortOrder,
    };
    try {
      if (isEdit) {
        await update({ id: form.id, ...payload, isActive: form.isActive });
        toast.success('Game mode updated.');
      } else {
        await create(payload);
        toast.success('Game mode created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save game mode.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Game mode removed.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete game mode. It may still be used by a tournament.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Game Modes Management"
        description="Each game has its own custom modes (name, icon, and team size) e.g. Battle Royale, CS/LW 1v1, Only Head 2v2, CS 4v4."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Mode
          </Button>
        }
      />

      <div className="mb-6 max-w-xs">
        <Select value={gameFilter} onValueChange={setGameFilter}>
          <SelectTrigger>
            <SelectValue placeholder="Filter by game" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Games</SelectItem>
            {(games ?? []).map(g => (
              <SelectItem key={g.id} value={String(g.id)}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading game modes...</p>
      ) : (
        <div className="space-y-6">
          {groupedByGame.map(([gameName, gameModes]) => (
            <div key={gameName}>
              <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{gameName}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {gameModes.map(m => (
                  <Card key={m.id}>
                    <CardContent className="flex items-center gap-3 p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10">
                        <img
                          src={m.icon_url || '/assets/images/default.svg'}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{m.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.team_size}v{m.team_size}
                        </p>
                      </div>
                      {!m.is_active && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                          Inactive
                        </span>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => openEdit(m)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(m.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          {modes?.length === 0 && <p className="text-sm text-muted-foreground">No game modes yet.</p>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Game Mode' : 'Add Game Mode'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Game</Label>
              <Select value={form.gameId} onValueChange={v => setForm({ ...form, gameId: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select game" />
                </SelectTrigger>
                <SelectContent>
                  {(games ?? []).map(g => (
                    <SelectItem key={g.id} value={String(g.id)}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input
                placeholder="e.g. Battle Royale, CS/LW 1V1, Only Head 2V2"
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Icon / Image URL</Label>
              <Input
                placeholder="/assets/images/default.svg"
                value={form.iconUrl}
                onChange={e => setForm({ ...form, iconUrl: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Team Size (players per team)</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.teamSize}
                  onChange={e => setForm({ ...form, teamSize: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Sort Order</Label>
                <Input
                  type="number"
                  value={form.sortOrder}
                  onChange={e => setForm({ ...form, sortOrder: Number(e.target.value) })}
                />
              </div>
            </div>
            {isEdit && (
              <div className="flex items-center gap-2">
                <Label>Active</Label>
                <Switch checked={form.isActive} onCheckedChange={v => setForm({ ...form, isActive: v })} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Create Mode'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this game mode?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Tournaments using this mode will keep their data but lose their format tag. This action cannot be undone.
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
