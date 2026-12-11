import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadTournamentById from '@/actions/loadTournamentById';
import loadRegistrationsByTournament from '@/actions/loadRegistrationsByTournament';
import loadMatchesByTournament from '@/actions/loadMatchesByTournament';
import createMatch from '@/actions/createMatch';
import updateMatchResult from '@/actions/updateMatchResult';
import deleteMatch from '@/actions/deleteMatch';
import UploadMatchResultsDialog from '@/app/components/admin/UploadMatchResultsDialog';
import AdminSlotManager from '@/app/components/admin/AdminSlotManager';
import PageHeader from '@/app/components/PageHeader';
import StatusBadge from '@/app/components/StatusBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import loadTournamentSlots from '@/actions/loadTournamentSlots';
import type { Match, Registration, SlotInfo } from '@/app/lib/types';

const emptyMatchForm = {
  roundNumber: '1',
  matchNumber: '1',
  playerAId: '',
  playerBId: '',
};

export default function AdminBracket() {
  const { id } = useParams();
  const [tournamentRows] = useLoadAction(loadTournamentById, [], { id });
  const tournament = tournamentRows?.[0];

  const [registrations]: [Registration[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadRegistrationsByTournament,
    [],
    { tournamentId: id },
  );
  const [matches, loading, , refresh]: [Match[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMatchesByTournament,
    [],
    { tournamentId: id },
  );
  const [slots, , , refreshSlots]: [SlotInfo[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadTournamentSlots,
    [],
    { tournamentId: id },
  );

  const [create, creating] = useMutateAction(createMatch);
  const [updateResult] = useMutateAction(updateMatchResult);
  const [remove] = useMutateAction(deleteMatch);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyMatchForm);
  const [resultDraft, setResultDraft] = useState<Record<number, { a: string; b: string }>>({});

  const handleCreate = async () => {
    if (!form.playerAId) return;
    try {
      await create({
        tournamentId: id,
        roundNumber: form.roundNumber,
        matchNumber: form.matchNumber,
        playerAId: form.playerAId,
        playerBId: form.playerBId || null,
        scheduledAt: null,
        status: 'pending',
      });
      toast.success('Match added.');
      setOpen(false);
      setForm(emptyMatchForm);
      refresh();
    } catch {
      toast.error('Failed to add match.');
    }
  };

  const handleSaveResult = async (m: Match) => {
    const draft = resultDraft[m.id] ?? { a: String(m.player_a_score ?? ''), b: String(m.player_b_score ?? '') };
    const scoreA = Number(draft.a);
    const scoreB = Number(draft.b);
    const winnerId = scoreA > scoreB ? m.player_a_id : scoreB > scoreA ? m.player_b_id : null;
    try {
      await updateResult({
        id: m.id,
        playerAScore: draft.a === '' ? null : scoreA,
        playerBScore: draft.b === '' ? null : scoreB,
        winnerId,
        status: 'completed',
      });
      toast.success('Result saved.');
      refresh();
    } catch {
      toast.error('Failed to save result.');
    }
  };

  const handleDeleteMatch = async (matchId: number) => {
    try {
      await remove({ id: matchId });
      refresh();
    } catch {
      toast.error('Failed to delete match.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
      <Link to="/admin/tournaments" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back to tournaments
      </Link>

      <PageHeader
        title={tournament ? `Bracket · ${tournament.title}` : 'Bracket'}
        description="Manage matches and record results for this tournament."
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-1.5 h-4 w-4" /> Add Match
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Match</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Round</Label>
                    <Input type="number" value={form.roundNumber} onChange={e => setForm({ ...form, roundNumber: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Match #</Label>
                    <Input type="number" value={form.matchNumber} onChange={e => setForm({ ...form, matchNumber: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Player A</Label>
                  <Select value={form.playerAId} onValueChange={v => setForm({ ...form, playerAId: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select player" />
                    </SelectTrigger>
                    <SelectContent>
                      {(registrations ?? []).map(r => (
                        <SelectItem key={r.id} value={String(r.player_id)}>
                          {r.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Player B</Label>
                  <Select value={form.playerBId} onValueChange={v => setForm({ ...form, playerBId: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select player (optional - bye)" />
                    </SelectTrigger>
                    <SelectContent>
                      {(registrations ?? []).map(r => (
                        <SelectItem key={r.id} value={String(r.player_id)}>
                          {r.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={handleCreate} disabled={creating}>
                  Add Match
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <Tabs defaultValue="bracket">
        <TabsList>
          <TabsTrigger value="bracket">Bracket & Matches</TabsTrigger>
          <TabsTrigger value="slots">Slots</TabsTrigger>
        </TabsList>

        <TabsContent value="slots" className="space-y-3">
          {tournament && <AdminSlotManager tournament={tournament} slots={slots ?? []} onChanged={refreshSlots} />}
        </TabsContent>

        <TabsContent value="bracket">
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading matches...</p>
      ) : (
        <div className="space-y-3">
          {(matches ?? []).map(m => {
            const draft = resultDraft[m.id] ?? { a: String(m.player_a_score ?? ''), b: String(m.player_b_score ?? '') };
            return (
              <Card key={m.id}>
                <CardContent className="flex flex-wrap items-center gap-4 p-4">
                  <div className="text-xs font-medium text-muted-foreground">
                    R{m.round_number} · M{m.match_number}
                  </div>
                  <div className="flex flex-1 items-center gap-2">
                    <span className="min-w-[100px] truncate text-sm font-medium">{m.player_a_name ?? 'TBD'}</span>
                    <Input
                      className="w-16"
                      type="number"
                      value={draft.a}
                      onChange={e => setResultDraft({ ...resultDraft, [m.id]: { ...draft, a: e.target.value } })}
                    />
                    <span className="text-xs text-muted-foreground">vs</span>
                    <Input
                      className="w-16"
                      type="number"
                      value={draft.b}
                      onChange={e => setResultDraft({ ...resultDraft, [m.id]: { ...draft, b: e.target.value } })}
                    />
                    <span className="min-w-[100px] truncate text-sm font-medium">{m.player_b_name ?? 'TBD'}</span>
                  </div>
                  <StatusBadge status={m.status} />
                  <Button size="sm" onClick={() => handleSaveResult(m)}>
                    Save Result
                  </Button>
                  <UploadMatchResultsDialog
                    matchId={m.id}
                    tournamentId={id ?? ''}
                    registrations={registrations ?? []}
                    defaultPerKillAmount={tournament?.per_kill_amount ?? 0}
                    onSaved={refresh}
                  />
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteMatch(m.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </CardContent>
              </Card>
            );
          })}
          {matches?.length === 0 && <p className="text-sm text-muted-foreground">No matches created yet.</p>}
        </div>
      )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
