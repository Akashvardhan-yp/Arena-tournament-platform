import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/app/components/StatusBadge';
import { formatCurrency, formatDateTime } from '@/app/lib/format';
import type { Tournament } from '@/app/lib/types';
import { Trophy, Users, CalendarClock, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function TournamentCard({ tournament }: { tournament: Tournament }) {
  const registered = tournament.registered_count ?? 0;
  const spotsLeft = Math.max(tournament.max_participants - registered, 0);
  const isFull = spotsLeft <= 0;
  const fillPercent = tournament.max_participants > 0 ? Math.min((registered / tournament.max_participants) * 100, 100) : 0;
  const entryLabel = tournament.is_sunday_special
    ? `${tournament.entry_coins} coins`
    : tournament.entry_fee > 0
    ? formatCurrency(tournament.entry_fee)
    : 'Free';
  const modeLabel = tournament.mode_name || 'Tournament';

  return (
    <Link to={`/tournaments/${tournament.id}`}>
      <Card className="overflow-hidden transition-shadow hover:shadow-md">
        <div className="space-y-4 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-border">
                <img
                  src={tournament.game_icon_url || '/assets/images/default.svg'}
                  alt={tournament.game_name ?? ''}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base font-bold leading-tight">{tournament.title}</p>
                <p className="truncate text-xs text-muted-foreground">{tournament.game_name}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <StatusBadge status={tournament.status} />
              {tournament.category === 'igl' ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">IGL SPECIAL</span> : null}
              {tournament.arena_pass_eligible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-fuchsia-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <Crown className="h-2.5 w-2.5" /> Members
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2.5">
              <Trophy className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Prize Pool</p>
                <p className="truncate text-sm font-semibold">{formatCurrency(tournament.prize_pool)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Entry Fee</p>
                <p className="truncate text-sm font-semibold">{entryLabel}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2.5">
              <Users className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Participants</p>
                <p className="truncate text-sm font-semibold">
                  {registered}/{tournament.max_participants}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2.5">
              <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Start Time</p>
                <p className="truncate text-sm font-semibold">{formatDateTime(tournament.start_time)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Progress value={fillPercent} className="h-1.5" />
            <p className="text-[11px] text-muted-foreground">
              {isFull ? 'Full' : `${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} left`}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-semibold capitalize text-muted-foreground">
              {modeLabel}
            </span>
            <Button
              className={cn(
                'flex-1',
                !isFull && 'border-none bg-brand-gradient text-white shadow-brand hover:opacity-90',
              )}
              disabled={isFull}
              tabIndex={-1}
            >
              {isFull ? 'Full' : 'Join Tournament'}
            </Button>
          </div>
        </div>
      </Card>
    </Link>
  );
}
