import type { SlotInfo } from '@/app/lib/types';

export const TEAM_SLOT_LABELS = ['A', 'B', 'C', 'D'] as const;

export interface TeamRow {
  teamIndex: number;
  teamSlot: string;
  slotNumber: number;
}

export interface TeamGroup {
  teamIndex: number;
  rows: TeamRow[];
}

// Given a tournament's max participants and its mode's team size (1 = Solo,
// 2 = Duo, 4 = Squad), builds the flat slot numbering (1..max_participants)
// and, for team modes, groups slots into per-team rows with A/B/C/D positions.
export function buildTeamGroups(maxParticipants: number, teamSize: number): TeamGroup[] {
  const size = teamSize && teamSize > 1 ? teamSize : 1;
  const teamCount = Math.ceil(maxParticipants / size);
  const groups: TeamGroup[] = [];
  let slotNumber = 1;
  for (let teamIndex = 1; teamIndex <= teamCount; teamIndex += 1) {
    const rows: TeamRow[] = [];
    for (let pos = 0; pos < size; pos += 1) {
      if (slotNumber > maxParticipants) break;
      rows.push({ teamIndex, teamSlot: TEAM_SLOT_LABELS[pos] ?? String(pos + 1), slotNumber });
      slotNumber += 1;
    }
    groups.push({ teamIndex, rows });
  }
  return groups;
}

export type SlotState = 'open' | 'taken' | 'locked_by_me' | 'locked_by_other';

export interface SlotMeta {
  state: SlotState;
  occupant?: SlotInfo;
}

// Merges live slot data (booked registrations + active locks) from
// loadTournamentSlots into a slot_number -> state/occupant lookup.
export function buildSlotMetaMap(slots: SlotInfo[] | null | undefined, currentPlayerId: number | null): Map<number, SlotMeta> {
  const map = new Map<number, SlotMeta>();
  for (const s of slots ?? []) {
    if (s.player_id) {
      map.set(s.slot_number, { state: 'taken', occupant: s });
    } else if (s.booked_by_player_id) {
      const isMine = currentPlayerId != null && s.booked_by_player_id === currentPlayerId;
      map.set(s.slot_number, { state: isMine ? 'locked_by_me' : 'locked_by_other', occupant: s });
    }
  }
  return map;
}

export function isSlotSelectable(meta: SlotMeta | undefined): boolean {
  return !meta || meta.state === 'locked_by_me';
}

// Selection mode drives how clicking a slot behaves:
// - 'multi': Solo paid tournaments - a player can pick as many open slots as
//   he wants for himself and friends, only capped by remaining capacity.
// - 'team-partial': paid Duo/Squad - a player can pick any number of the
//   currently-open seats within a single team (1 up to that team's size).
//   Seats left unselected stay open for other players to join individually.
// - 'single': free or Sunday Special Duo/Squad - a player may only hold one
//   open position at a time; teams fill up as separate players join independently.
// - 'single-solo': solo Free or Sunday Special matches - a player may only
//   hold one open slot at a time. Unlike 'single', tapping a second slot while
//   one is already selected is blocked outright (with a toast) instead of
//   silently swapping the selection, and every other open slot is visually
//   disabled once a slot is picked.
export type SelectionMode = 'multi' | 'team-partial' | 'single' | 'single-solo';

export function getSelectionMode(teamSize: number, isPaid: boolean, isSundaySpecial = false): SelectionMode {
  if (teamSize <= 1) {
    if (isSundaySpecial) return 'single-solo';
    return isPaid ? 'multi' : 'single-solo';
  }
  return isPaid ? 'team-partial' : 'single';
}

// Returns the team group that a given slot number belongs to (or null if the
// slot is not part of any group, e.g. out of range).
export function findTeamGroup(groups: TeamGroup[], slotNumber: number): TeamGroup | null {
  return groups.find(g => g.rows.some(r => r.slotNumber === slotNumber)) ?? null;
}

// Returns every currently-open (unbooked, unlocked-by-others) seat in the same
// team row as slotNumber. Used to figure out how many more seats a player is
// still allowed to pick within that team (partial booking is capped at the
// team's remaining open seats).
export function getOpenRowSlots(
  groups: TeamGroup[],
  slotNumber: number,
  slotMeta: Map<number, SlotMeta>,
): number[] {
  const group = findTeamGroup(groups, slotNumber);
  if (!group) return [slotNumber];
  return group.rows
    .map(r => r.slotNumber)
    .filter(n => isSlotSelectable(slotMeta.get(n)));
}
