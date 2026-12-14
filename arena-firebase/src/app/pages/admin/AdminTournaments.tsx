import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadTournaments from '@/actions/loadTournaments';
import loadAllGames from '@/actions/loadAllGames';
import loadAllGameModes from '@/actions/loadAllGameModes';
import createTournament from '@/actions/createTournament';
import updateTournament from '@/actions/updateTournament';
import deleteTournament from '@/actions/deleteTournament';
import reserveAllSlots from '@/actions/reserveAllSlots';
import TournamentTierEligibilityPanel from '@/app/components/admin/TournamentTierEligibilityPanel';
import { buildTeamGroups } from '@/app/lib/slots';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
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
import { formatCurrency, formatDate } from '@/app/lib/format';
import { Pencil, Plus, Trash2, ListTree, Sparkles, Crown, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import type { Game, GameMode, Tournament } from '@/app/lib/types';

const emptyForm = {
  id: 0,
  gameId: '',
  title: '',
  modeId: '',
  status: 'upcoming',
  category: 'regular',
  entryFee: '0',
  prizePool: '0',
  maxParticipants: '16',
  rules: '',
  bannerUrl: '',
  startTime: '',
  endTime: '',
  isFeatured: false,
  isSundaySpecial: false,
  entryCoins: '0',
  reserveAllSlots: false,
  arenaPassEligible: false,
  arenaPassEarlyAccess: false,
  roomId: '',
  roomPassword: '',
};

function toDatetimeLocal(value: string | null) {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminTournaments() {
  const [tournaments, loading, , refresh]: [Tournament[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadTournaments,
    [],
    { gameId: null, status: null, modeId: null },
  );
  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadAllGames, [], {});
  const [modes]: [GameMode[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadAllGameModes, [], {});
  const [create, creating] = useMutateAction(createTournament);
  const [update, updating] = useMutateAction(updateTournament);
  const [remove] = useMutateAction(deleteTournament);
  const [reserveAll] = useMutateAction(reserveAllSlots);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const activeModes = (modes ?? []).filter(m => m.is_active && String(m.game_id) === form.gameId);

  const selectedMode = (modes ?? []).find(m => String(m.id) === form.modeId) ?? null;
  const selectedTeamSize = selectedMode ? Number(selectedMode.team_size) : 1;
  const maxParticipantsNum = Number(form.maxParticipants) || 0;
  const slotSplitLabel =
    maxParticipantsNum > 0 && selectedTeamSize > 1
      ? `${maxParticipantsNum} slots = ${Math.ceil(maxParticipantsNum / selectedTeamSize)} team${
          Math.ceil(maxParticipantsNum / selectedTeamSize) === 1 ? '' : 's'
        } of ${selectedTeamSize} (${
          maxParticipantsNum % selectedTeamSize === 0
            ? 'evenly split'
            : `last team gets ${maxParticipantsNum % selectedTeamSize}`
        })`
      : maxParticipantsNum > 0
      ? `${maxParticipantsNum} solo slots`
      : '';

  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (t: Tournament) => {
    setForm({
      id: t.id,
      gameId: String(t.game_id),
      title: t.title,
      modeId: t.mode_id ? String(t.mode_id) : '',
      status: t.status,
      category: t.category ?? 'regular',
      entryFee: String(t.entry_fee),
      prizePool: String(t.prize_pool),
      maxParticipants: String(t.max_participants),
      rules: t.rules ?? '',
      bannerUrl: t.banner_url ?? '',
      startTime: toDatetimeLocal(t.start_time),
      endTime: toDatetimeLocal(t.end_time),
      isFeatured: t.is_featured,
      isSundaySpecial: t.is_sunday_special,
      entryCoins: String(t.entry_coins ?? 0),
      reserveAllSlots: false,
      arenaPassEligible: t.arena_pass_eligible ?? false,
      arenaPassEarlyAccess: t.arena_pass_early_access ?? false,
      roomId: t.room_id ?? '',
      roomPassword: t.room_password ?? '',
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.title || !form.gameId) return;
    const payload = {
      gameId: form.gameId,
      title: form.title,
      modeId: form.modeId || null,
      status: form.status,
      category: form.category,
      entryFee: form.entryFee || '0',
      prizePool: form.prizePool || '0',
      maxParticipants: form.maxParticipants || '0',
      rules: form.rules || null,
      bannerUrl: form.bannerUrl || null,
      startTime: form.startTime ? new Date(form.startTime).toISOString() : null,
      endTime: form.endTime ? new Date(form.endTime).toISOString() : null,
      isFeatured: form.isFeatured,
      isSundaySpecial: form.isSundaySpecial,
      entryCoins: form.entryCoins || '0',
      arenaPassEligible: form.arenaPassEligible,
      arenaPassEarlyAccess: form.arenaPassEarlyAccess,
      roomId: form.roomId.trim() || null,
      roomPassword: form.roomPassword.trim() || null,
    };
    try {
      if (isEdit) {
        const result = await update({ id: form.id, ...payload }) as { refunded?: number; skipped?: number; success?: boolean } | null;
        if (form.status === 'cancelled' && typeof result?.refunded === 'number') {
          toast.success(`Tournament cancelled. ${result.refunded} player entry refund(s) completed.${result.skipped ? ` ${result.skipped} already-refunded or unpaid registration(s) skipped.` : ''}`);
        } else {
          toast.success('Tournament updated.');
        }
      } else {
        const canReserveAll = form.reserveAllSlots && (Number(form.entryFee || '0') === 0 || form.isSundaySpecial);
        const created = await create(payload);
        const newId = Array.isArray(created) ? created[0]?.id : (created as { id?: number } | null)?.id;
        if (canReserveAll && newId) {
          const groups = buildTeamGroups(maxParticipantsNum, selectedTeamSize);
          const slotNumbers: number[] = [];
          const teamIndexes: (number | null)[] = [];
          const teamSlots: (string | null)[] = [];
          for (const g of groups) {
            for (const r of g.rows) {
              slotNumbers.push(r.slotNumber);
              teamIndexes.push(selectedTeamSize > 1 ? r.teamIndex : null);
              teamSlots.push(selectedTeamSize > 1 ? r.teamSlot : null);
            }
          }
          await reserveAll({ tournamentId: newId, slotNumbers, teamIndexes, teamSlots });
        }
        toast.success('Tournament created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save tournament.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Tournament removed.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete tournament.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader
        title="Tournaments Management"
        description="Create and manage tournaments across all games."
        action={
          <Button onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" /> New Tournament
          </Button>
        }
      />

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading tournaments...</p>
      ) : (
        <div className="space-y-3">
          {(tournaments ?? []).map(t => (
            <Card key={t.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <img src={t.banner_url || '/assets/images/default.svg'} className="h-12 w-20 rounded-lg object-cover" alt="" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">{t.title}</p>
                    <StatusBadge status={t.status} />
                    {t.is_sunday_special && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                        <Sparkles className="h-3 w-3" /> Sunday Special
                      </span>
                    )}
                    {t.arena_pass_eligible && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-fuchsia-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                        <Crown className="h-3 w-3" /> Members
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t.game_name} &middot; {t.mode_name ?? 'No format'} &middot; {formatDate(t.start_time)}
                  </p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>{formatCurrency(t.prize_pool)} prize</p>
                  <p>
                    {t.registered_count}/{t.max_participants} joined
                  </p>
                </div>
                <Link to={`/admin/tournaments/${t.id}/bracket`}>
                  <Button variant="ghost" size="icon">
                    <ListTree className="h-4 w-4" />
                  </Button>
                </Link>
                <Button variant="ghost" size="icon" onClick={() => openEdit(t)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(t.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEdit ? 'Edit Tournament' : 'New Tournament'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Game</Label>
                <Select value={form.gameId} onValueChange={v => setForm({ ...form, gameId: v, modeId: '' })}>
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
                <Label>Format</Label>
                <Select value={form.modeId} onValueChange={v => setForm({ ...form, modeId: v })} disabled={!form.gameId}>
                  <SelectTrigger>
                    <SelectValue placeholder={form.gameId ? 'Select format' : 'Pick a game first'} />
                  </SelectTrigger>
                  <SelectContent>
                    {activeModes.map(m => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        {m.name} ({m.team_size} player{m.team_size === 1 ? '' : 's'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tournament Type</Label>
                <Select value={form.category} onValueChange={v => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="regular">Regular</SelectItem>
                    <SelectItem value="igl">IGL — Long-term special match</SelectItem>
                  </SelectContent>
                </Select>
                {form.category === 'igl' ? <p className="text-xs text-muted-foreground">IGL matches can be published months ahead. Players will see the scheduled date and available booking slots in advance.</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upcoming">Upcoming</SelectItem>
                    <SelectItem value="live">Live</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Max Participants</Label>
                <Input
                  type="number"
                  value={form.maxParticipants}
                  onChange={e => setForm({ ...form, maxParticipants: e.target.value })}
                />
                {slotSplitLabel && <p className="text-xs text-muted-foreground">{slotSplitLabel}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Entry Fee</Label>
                <Input type="number" value={form.entryFee} onChange={e => setForm({ ...form, entryFee: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Prize Pool</Label>
                <Input type="number" value={form.prizePool} onChange={e => setForm({ ...form, prizePool: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input type="datetime-local" value={form.startTime} onChange={e => setForm({ ...form, startTime: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input type="datetime-local" value={form.endTime} onChange={e => setForm({ ...form, endTime: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Banner URL</Label>
              <Input value={form.bannerUrl} onChange={e => setForm({ ...form, bannerUrl: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Rules</Label>
              <Textarea rows={3} value={form.rules} onChange={e => setForm({ ...form, rules: e.target.value })} />
            </div>
            <div className="rounded-lg border border-border p-3">
              <Label className="flex items-center gap-1 text-sm font-medium">
                <KeyRound className="h-3.5 w-3.5 text-muted-foreground" /> Room Details
              </Label>
              <p className="mb-3 mt-1 text-xs text-muted-foreground">
                Optional. Add or update the match room ID and password any time - registered players are notified instantly.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Room ID</Label>
                  <Input
                    value={form.roomId}
                    onChange={e => setForm({ ...form, roomId: e.target.value })}
                    placeholder="e.g. 123456789"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Room Password</Label>
                  <Input
                    value={form.roomPassword}
                    onChange={e => setForm({ ...form, roomPassword: e.target.value })}
                    placeholder="e.g. arena123"
                  />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.isFeatured} onCheckedChange={v => setForm({ ...form, isFeatured: v })} />
              <Label>Featured on homepage</Label>
            </div>
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.arenaPassEligible}
                  onCheckedChange={v => setForm({ ...form, arenaPassEligible: v, arenaPassEarlyAccess: v ? form.arenaPassEarlyAccess : false })}
                />
                <Label className="flex items-center gap-1">
                  <Crown className="h-3.5 w-3.5 text-fuchsia-600" /> Arena Pass member-only tournament
                </Label>
              </div>
              {form.arenaPassEligible && (
                <div className="mt-3 flex items-center gap-2">
                  <Switch
                    checked={form.arenaPassEarlyAccess}
                    onCheckedChange={v => setForm({ ...form, arenaPassEarlyAccess: v })}
                  />
                  <Label>Give Arena Pass members priority registration window</Label>
                </div>
              )}
            </div>
            {isEdit && form.id > 0 && <TournamentTierEligibilityPanel tournamentId={form.id} />}
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.isSundaySpecial}
                  onCheckedChange={v => setForm({ ...form, isSundaySpecial: v })}
                />
                <Label className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Sunday Special (coin-gated entry)
                </Label>
              </div>
              {form.isSundaySpecial && (
                <div className="mt-3 space-y-1.5">
                  <Label>Entry Coins Required</Label>
                  <Input
                    type="number"
                    className="w-32"
                    value={form.entryCoins}
                    onChange={e => setForm({ ...form, entryCoins: e.target.value })}
                  />
                </div>
              )}
            </div>
            {!isEdit && (Number(form.entryFee || '0') === 0 || form.isSundaySpecial) && (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-border p-3">
                <Switch
                  checked={form.reserveAllSlots}
                  onCheckedChange={v => setForm({ ...form, reserveAllSlots: v })}
                />
                <div>
                  <Label>Reserve all slots</Label>
                  <p className="text-xs text-muted-foreground">
                    Fill every slot immediately so the tournament opens with zero slots available to players.
                  </p>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Create Tournament'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this tournament?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            This will remove all registrations and matches linked to it. This action cannot be undone.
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
