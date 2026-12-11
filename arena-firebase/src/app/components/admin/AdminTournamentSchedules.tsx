import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadTournamentSchedules from '@/actions/loadTournamentSchedules';
import loadDueTournamentSchedules from '@/actions/loadDueTournamentSchedules';
import createTournamentSchedule from '@/actions/createTournamentSchedule';
import updateTournamentSchedule from '@/actions/updateTournamentSchedule';
import deleteTournamentSchedule from '@/actions/deleteTournamentSchedule';
import generateScheduledTournaments from '@/actions/generateScheduledTournaments';
import reserveAllSlots from '@/actions/reserveAllSlots';
import { buildTeamGroups } from '@/app/lib/slots';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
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
import { formatCurrency } from '@/app/lib/format';
import { CalendarClock, Pencil, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Game, GameMode, TournamentSchedule } from '@/app/lib/types';

interface AdminTournamentSchedulesProps {
  games: Game[];
  modes: GameMode[];
}

const emptyForm = {
  id: 0,
  gameId: '',
  modeId: '',
  titleTemplate: '',
  dailyTime: '18:00',
  maxParticipants: '16',
  prizePool: '0',
  rules: '',
  bannerUrl: '',
  isFeatured: false,
  sundaySpecialOnSunday: true,
  entryCoins: '0',
  sundayEntryCoins: '0',
  reserveAllSlots: false,
  isActive: true,
};

function todayInfo() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const todayDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const isSunday = now.getDay() === 0;
  return { todayDate, isSunday };
}

export default function AdminTournamentSchedules({ games, modes }: AdminTournamentSchedulesProps) {
  const [schedules, loading, , refresh]: [TournamentSchedule[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadTournamentSchedules, [], {});
  const [create, creating] = useMutateAction(createTournamentSchedule);
  const [update, updating] = useMutateAction(updateTournamentSchedule);
  const [remove] = useMutateAction(deleteTournamentSchedule);
  const [loadDue] = useMutateAction(loadDueTournamentSchedules);
  const [generate] = useMutateAction(generateScheduledTournaments);
  const [reserveAll] = useMutateAction(reserveAllSlots);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  const activeModes = (modes ?? []).filter(m => m.is_active && String(m.game_id) === form.gameId);
  const isEdit = form.id > 0;

  const openCreate = () => {
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (s: TournamentSchedule) => {
    setForm({
      id: s.id,
      gameId: String(s.game_id),
      modeId: s.mode_id ? String(s.mode_id) : '',
      titleTemplate: s.title_template,
      dailyTime: s.daily_time?.slice(0, 5) ?? '18:00',
      maxParticipants: String(s.max_participants),
      prizePool: String(s.prize_pool),
      rules: s.rules ?? '',
      bannerUrl: s.banner_url ?? '',
      isFeatured: s.is_featured,
      sundaySpecialOnSunday: s.sunday_special_on_sunday,
      entryCoins: String(s.entry_coins ?? 0),
      sundayEntryCoins: String(s.sunday_entry_coins ?? 0),
      reserveAllSlots: s.reserve_all_slots,
      isActive: s.is_active,
    });
    setOpen(true);
  };

  const handleSubmit = async () => {
    if (!form.titleTemplate || !form.gameId) return;
    const payload = {
      gameId: form.gameId,
      modeId: form.modeId || null,
      titleTemplate: form.titleTemplate,
      dailyTime: form.dailyTime,
      maxParticipants: form.maxParticipants || '0',
      prizePool: form.prizePool || '0',
      rules: form.rules || null,
      bannerUrl: form.bannerUrl || null,
      isFeatured: form.isFeatured,
      sundaySpecialOnSunday: form.sundaySpecialOnSunday,
      entryCoins: form.entryCoins || '0',
      sundayEntryCoins: form.sundayEntryCoins || '0',
      reserveAllSlots: form.reserveAllSlots,
      isActive: form.isActive,
    };
    try {
      if (isEdit) {
        await update({ id: form.id, ...payload });
        toast.success('Schedule updated.');
      } else {
        await create(payload);
        toast.success('Schedule created.');
      }
      setOpen(false);
      refresh();
    } catch {
      toast.error('Failed to save schedule.');
    }
  };

  const handleDelete = async () => {
    if (deleteId == null) return;
    try {
      await remove({ id: deleteId });
      toast.success('Schedule removed.');
      setDeleteId(null);
      refresh();
    } catch {
      toast.error('Failed to delete schedule.');
    }
  };

  const handleRunNow = async () => {
    setRunning(true);
    try {
      const { todayDate, isSunday } = todayInfo();
      const due = await loadDue({ todayDate });
      const dueList: { id: number; reserve_all_slots?: boolean; max_participants: number; team_size: number }[] =
        Array.isArray(due) ? due : [];
      let createdCount = 0;
      for (const item of dueList) {
        const result = await generate({ scheduleId: item.id, todayDate, isSunday });
        const rows: { tournament_id?: number }[] = Array.isArray(result) ? result : [];
        const tournamentId = rows[0]?.tournament_id;
        if (tournamentId) {
          createdCount += 1;
          if (item.reserve_all_slots) {
            const groups = buildTeamGroups(Number(item.max_participants), Number(item.team_size));
            const slotNumbers: number[] = [];
            const teamIndexes: (number | null)[] = [];
            const teamSlots: (string | null)[] = [];
            for (const g of groups) {
              for (const r of g.rows) {
                slotNumbers.push(r.slotNumber);
                teamIndexes.push(Number(item.team_size) > 1 ? r.teamIndex : null);
                teamSlots.push(Number(item.team_size) > 1 ? r.teamSlot : null);
              }
            }
            await reserveAll({ tournamentId, slotNumbers, teamIndexes, teamSlots });
          }
        }
      }
      toast.success(createdCount > 0 ? `Generated ${createdCount} tournament(s) for today.` : 'All schedules already generated for today.');
      refresh();
    } catch {
      toast.error('Failed to run schedules.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border p-3">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">
            Schedules auto-create today's tournament once per day. On Sundays, schedules marked "Sunday Special on
            Sunday" generate as coin-gated Sunday Special instead of free. To run this automatically every day,
            connect a UI Bakery scheduled automation to call this generation trigger - use "Run now" below to test it
            or run it manually.
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={handleRunNow} disabled={running}>
            <Play className="mr-1.5 h-3.5 w-3.5" /> {running ? 'Running...' : 'Run now'}
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> New Schedule
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading schedules...</p>
      ) : (schedules ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No recurring schedules yet.</p>
      ) : (
        <div className="space-y-3">
          {(schedules ?? []).map(s => (
            <Card key={s.id}>
              <CardContent className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">{s.title_template}</p>
                    <Badge variant={s.is_active ? 'secondary' : 'outline'}>{s.is_active ? 'Active' : 'Paused'}</Badge>
                    {s.sunday_special_on_sunday && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                        <Sparkles className="h-3 w-3" /> Sunday Special on Sundays
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {s.game_name} &middot; {s.mode_name ?? 'No format'} &middot; Daily at {s.daily_time?.slice(0, 5)}
                  </p>
                </div>
                <div className="text-right text-xs text-muted-foreground">
                  <p>{formatCurrency(s.prize_pool)} prize</p>
                  <p>{s.max_participants} slots{s.reserve_all_slots ? ' · reserve all' : ''}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setDeleteId(s.id)}>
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
            <DialogTitle>{isEdit ? 'Edit Schedule' : 'New Daily Schedule'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Title Template</Label>
              <Input
                value={form.titleTemplate}
                onChange={e => setForm({ ...form, titleTemplate: e.target.value })}
                placeholder="e.g. Daily Free Match"
              />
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
                <Label>Daily Time</Label>
                <Input type="time" value={form.dailyTime} onChange={e => setForm({ ...form, dailyTime: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Max Participants</Label>
                <Input
                  type="number"
                  value={form.maxParticipants}
                  onChange={e => setForm({ ...form, maxParticipants: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Prize Pool</Label>
                <Input type="number" value={form.prizePool} onChange={e => setForm({ ...form, prizePool: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Entry Coins (free days)</Label>
                <Input type="number" value={form.entryCoins} onChange={e => setForm({ ...form, entryCoins: e.target.value })} />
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
            <div className="flex items-center gap-2">
              <Switch checked={form.isFeatured} onCheckedChange={v => setForm({ ...form, isFeatured: v })} />
              <Label>Featured on homepage</Label>
            </div>
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={form.sundaySpecialOnSunday}
                  onCheckedChange={v => setForm({ ...form, sundaySpecialOnSunday: v })}
                />
                <Label className="flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Replace with Sunday Special on Sundays
                </Label>
              </div>
              {form.sundaySpecialOnSunday && (
                <div className="mt-3 space-y-1.5">
                  <Label>Entry Coins Required (Sundays)</Label>
                  <Input
                    type="number"
                    className="w-32"
                    value={form.sundayEntryCoins}
                    onChange={e => setForm({ ...form, sundayEntryCoins: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-dashed border-border p-3">
              <Switch checked={form.reserveAllSlots} onCheckedChange={v => setForm({ ...form, reserveAllSlots: v })} />
              <div>
                <Label>Reserve all slots on generation</Label>
                <p className="text-xs text-muted-foreground">Each auto-created tournament opens with zero slots available.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.isActive} onCheckedChange={v => setForm({ ...form, isActive: v })} />
              <Label>Active</Label>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleSubmit} disabled={creating || updating}>
              {isEdit ? 'Save Changes' : 'Create Schedule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId != null} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this schedule?</AlertDialogTitle>
          </AlertDialogHeader>
          <p className="text-sm text-muted-foreground">
            Future tournaments will no longer be auto-generated from this schedule. Already-created tournaments are
            not affected.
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
