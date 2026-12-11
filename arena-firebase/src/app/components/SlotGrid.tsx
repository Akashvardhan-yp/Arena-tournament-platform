import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { buildTeamGroups, isSlotSelectable, type SlotMeta } from '@/app/lib/slots';
import { Lock, User } from 'lucide-react';

interface SlotGridProps {
  maxParticipants: number;
  teamSize: number;
  slotMeta: Map<number, SlotMeta>;
  selected: number[];
  onToggle: (slotNumber: number) => void;
  maxSelectable?: number;
}

function slotClasses(meta: SlotMeta | undefined, isSelected: boolean) {
  if (isSelected) return 'border-none bg-brand-gradient text-white shadow-brand';
  if (!meta) return 'border-border bg-background hover:border-primary/60';
  if (meta.state === 'taken') return 'border-border bg-muted text-muted-foreground cursor-not-allowed';
  if (meta.state === 'locked_by_other') return 'border-amber-300 bg-amber-50 text-amber-700 cursor-not-allowed';
  return 'border-border bg-background hover:border-primary/60';
}

function SlotCell({
  slotNumber,
  meta,
  isSelected,
  disabled,
  onToggle,
  label,
}: {
  slotNumber: number;
  meta: SlotMeta | undefined;
  isSelected: boolean;
  disabled: boolean;
  onToggle: (slotNumber: number) => void;
  label?: string;
}) {
  const takenName = meta?.occupant?.username ?? meta?.occupant?.booked_by_username;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onToggle(slotNumber)}
      title={
        meta?.state === 'taken'
          ? `Taken by ${takenName ?? 'player'}`
          : meta?.state === 'locked_by_other'
          ? 'Being booked by another player'
          : undefined
      }
      className={cn(
        'flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg border text-xs font-semibold transition-colors',
        slotClasses(meta, isSelected),
      )}
    >
      {meta?.state === 'taken' ? (
        <User className="h-3.5 w-3.5" />
      ) : meta?.state === 'locked_by_other' ? (
        <Lock className="h-3.5 w-3.5" />
      ) : (
        <Checkbox checked={isSelected} className="pointer-events-none h-3.5 w-3.5" />
      )}
      <span>{label ?? `#${slotNumber}`}</span>
    </button>
  );
}

export default function SlotGrid({ maxParticipants, teamSize, slotMeta, selected, onToggle, maxSelectable }: SlotGridProps) {
  const isTeamMode = teamSize > 1;

  if (!isTeamMode) {
    const slots = Array.from({ length: maxParticipants }, (_, i) => i + 1);
    return (
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
        {slots.map(slotNumber => {
          const meta = slotMeta.get(slotNumber);
          const isSelected = selected.includes(slotNumber);
          const limitReached = !isSelected && !!maxSelectable && selected.length >= maxSelectable;
          return (
            <SlotCell
              key={slotNumber}
              slotNumber={slotNumber}
              meta={meta}
              isSelected={isSelected}
              disabled={(!isSlotSelectable(meta) && !isSelected) || limitReached}
              onToggle={onToggle}
            />
          );
        })}
      </div>
    );
  }

  const groups = buildTeamGroups(maxParticipants, teamSize);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {groups.map(group => {
        const groupSlotNumbers = group.rows.map(r => r.slotNumber);
        const takenCount = groupSlotNumbers.filter(n => slotMeta.get(n)?.state === 'taken').length;
        const fullyTaken = takenCount === group.rows.length;
        const openCount = group.rows.length - takenCount;
        return (
          <div key={group.teamIndex} className="rounded-lg border border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold">Team {group.teamIndex}</span>
              {fullyTaken ? (
                <Badge variant="secondary" className="text-[10px]">
                  Full
                </Badge>
              ) : takenCount > 0 ? (
                <Badge variant="outline" className="text-[10px]">
                  {openCount} seat{openCount === 1 ? '' : 's'} open
                </Badge>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {group.rows.map(row => {
                const meta = slotMeta.get(row.slotNumber);
                const isSelected = selected.includes(row.slotNumber);
                const limitReached = !isSelected && !!maxSelectable && selected.length >= maxSelectable;
                return (
                  <SlotCell
                    key={row.slotNumber}
                    slotNumber={row.slotNumber}
                    meta={meta}
                    isSelected={isSelected}
                    disabled={(!isSlotSelectable(meta) && !isSelected) || limitReached}
                    onToggle={onToggle}
                    label={row.teamSlot}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
