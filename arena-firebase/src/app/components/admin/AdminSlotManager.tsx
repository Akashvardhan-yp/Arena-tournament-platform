import { useMutateAction } from '@arena/firebase-data';
import adminFreeSlot from '@/actions/adminFreeSlot';
import reserveSlot from '@/actions/reserveSlot';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { buildTeamGroups } from '@/app/lib/slots';
import { formatCurrency } from '@/app/lib/format';
import type { SlotInfo, Tournament } from '@/app/lib/types';
import { Lock, ShieldPlus, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';

interface AdminSlotManagerProps {
  tournament: Tournament;
  slots: SlotInfo[];
  onChanged: () => void;
}

export default function AdminSlotManager({ tournament, slots, onChanged }: AdminSlotManagerProps) {
  const [freeSlot, freeing] = useMutateAction(adminFreeSlot);
  const [reserve, reserving] = useMutateAction(reserveSlot);

  const bySlot = new Map(slots.map(s => [s.slot_number, s]));
  const teamSize = Number(tournament.team_size ?? 1);
  const groups = buildTeamGroups(tournament.max_participants, teamSize);
  const canReserve = Number(tournament.entry_fee) === 0 || tournament.is_sunday_special;

  const handleFree = async (slotNumber: number) => {
    try {
      await freeSlot({ tournamentId: tournament.id, slotNumber });
      toast.success(`Slot #${slotNumber} freed.`);
      onChanged();
    } catch {
      toast.error('Failed to free slot.');
    }
  };

  const handleReserve = async (slotNumber: number, teamIndex: number | null, teamSlot: string | null) => {
    try {
      await reserve({ tournamentId: tournament.id, slotNumber, teamIndex, teamSlot });
      toast.success(`Slot #${slotNumber} reserved.`);
      onChanged();
    } catch {
      toast.error('Failed to reserve slot.');
    }
  };

  const renderSlot = (slotNumber: number, label: string, teamIndex: number | null = null, teamSlot: string | null = null) => {
    const info = bySlot.get(slotNumber);
    const isLocked = info && !info.player_id;
    const isTaken = !!info?.player_id;
    return (
      <div
        key={slotNumber}
        className={
          'flex items-center justify-between gap-2 rounded-lg border p-2.5 text-sm ' +
          (isTaken ? 'border-border bg-muted/40' : isLocked ? 'border-amber-200 bg-amber-50' : 'border-dashed border-border')
        }
      >
        <div className="flex items-center gap-2 overflow-hidden">
          {isTaken ? (
            <User className="h-4 w-4 shrink-0 text-primary" />
          ) : isLocked ? (
            <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <span className="h-4 w-4 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{label}</p>
            {isTaken && (
              <p className="truncate text-xs text-muted-foreground">
                {info?.in_game_name || info?.username}
                {info?.amount_paid ? ` · ${formatCurrency(info.amount_paid)}` : ''}
              </p>
            )}
            {isLocked && <p className="truncate text-xs text-amber-700">Reserving...</p>}
            {!info && <p className="text-xs text-muted-foreground">Open</p>}
          </div>
        </div>
        {isTaken && (
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" disabled={freeing} onClick={() => handleFree(slotNumber)}>
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </Button>
        )}
        {!info && canReserve && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            disabled={reserving}
            title="Reserve this slot"
            onClick={() => handleReserve(slotNumber, teamIndex, teamSlot)}
          >
            <ShieldPlus className="h-3.5 w-3.5 text-muted-foreground" />
          </Button>
        )}
      </div>
    );
  };

  const occupiedCount = slots.filter(s => s.player_id).length;

  if (teamSize <= 1) {
    const slotNumbers = Array.from({ length: tournament.max_participants }, (_, i) => i + 1);
    return (
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Slots ({occupiedCount}/{tournament.max_participants} filled)</p>
            <Badge variant="secondary">{tournament.max_participants - occupiedCount} open</Badge>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {slotNumbers.map(n => renderSlot(n, `Slot #${n}`))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Teams ({occupiedCount}/{tournament.max_participants} filled)</p>
          <Badge variant="secondary">{tournament.max_participants - occupiedCount} open</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map(g => (
            <div key={g.teamIndex} className="rounded-lg border border-border p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Team {g.teamIndex}</p>
              <div className="grid grid-cols-2 gap-2">
                {g.rows.map(r => renderSlot(r.slotNumber, `${r.teamSlot} · #${r.slotNumber}`, r.teamIndex, r.teamSlot))}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
