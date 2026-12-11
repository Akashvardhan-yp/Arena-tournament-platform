import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMatchResults from '@/actions/loadMatchResults';
import uploadMatchResults from '@/actions/uploadMatchResults';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ListOrdered, Trophy, Skull, IndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { formatCurrency } from '@/app/lib/format';
import type { MatchResult, Registration } from '@/app/lib/types';

export default function UploadMatchResultsDialog({
  matchId,
  tournamentId,
  registrations,
  defaultPerKillAmount = 0,
  onSaved,
}: {
  matchId: number;
  tournamentId: number | string;
  registrations: Registration[];
  defaultPerKillAmount?: number;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [existingResults, , , refreshResults] = useLoadAction(
    loadMatchResults,
    [],
    { matchId },
    { enabled: open },
  ) as [MatchResult[], boolean, Error | null, () => Promise<void>];
  const [upload, uploading] = useMutateAction(uploadMatchResults);

  const [ranks, setRanks] = useState<Record<number, string>>({});
  const [kills, setKills] = useState<Record<number, string>>({});
  const [killAmount, setKillAmount] = useState(String(defaultPerKillAmount || 0));
  const [rankPrizes, setRankPrizes] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!open) return;
    if (existingResults && existingResults.length > 0) {
      const nextRanks: Record<number, string> = {};
      const nextKills: Record<number, string> = {};
      const nextPrizes: Record<number, string> = {};
      let sharedKillAmount = defaultPerKillAmount;
      existingResults.forEach(r => {
        nextRanks[r.player_id] = String(r.rank_position);
        nextKills[r.player_id] = String(r.kills ?? 0);
        nextPrizes[r.player_id] = String(r.rank_prize_amount ?? 0);
        if (r.kill_amount) sharedKillAmount = Number(r.kill_amount);
      });
      setRanks(nextRanks);
      setKills(nextKills);
      setRankPrizes(nextPrizes);
      setKillAmount(String(sharedKillAmount || 0));
    }
  }, [open, existingResults, defaultPerKillAmount]);

  const perKill = Number(killAmount) || 0;

  const handleSubmit = async () => {
    const entries = Object.entries(ranks)
      .map(([playerId, rank]) => {
        const pid = Number(playerId);
        const killCount = Number(kills[pid] ?? 0) || 0;
        const rankPrize = Number(rankPrizes[pid] ?? 0) || 0;
        return {
          playerId: pid,
          rank: Number(rank),
          kills: killCount,
          rankPrizeAmount: rankPrize,
          totalPayout: killCount * perKill + rankPrize,
        };
      })
      .filter(e => Number.isFinite(e.rank) && e.rank > 0);

    if (entries.length === 0) {
      toast.error('Assign at least one player rank.');
      return;
    }

    try {
      await upload({
        matchId,
        tournamentId,
        playerIds: entries.map(e => e.playerId),
        rankPositions: entries.map(e => e.rank),
        kills: entries.map(e => e.kills),
        killAmounts: entries.map(() => perKill),
        rankPrizeAmounts: entries.map(e => e.rankPrizeAmount),
      });
      const totalPrize = entries.reduce((sum, e) => sum + e.totalPayout, 0);
      toast.success(
        totalPrize > 0
          ? `Results uploaded. ${formatCurrency(totalPrize)} credited to player wallets.`
          : 'Results uploaded. Ranks and kills credited toward daily quests.',
      );
      setOpen(false);
      refreshResults();
      onSaved();
    } catch {
      toast.error('Failed to upload results.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ListOrdered className="mr-1.5 h-4 w-4" /> Upload Results
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Match Results</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Enter each player's finishing rank and kills. Payout is auto-calculated as{' '}
          <span className="font-semibold text-foreground">kills × per-kill rate + rank prize</span>. If a slot was
          booked by another player (multi-slot booking), that payout is combined into the booking player's wallet.
        </p>
        <div className="space-y-1.5">
          <Label>Per-kill rate (₹, applies to all players in this match)</Label>
          <div className="relative w-32">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
            <Input type="number" min={0} className="pl-7" value={killAmount} onChange={e => setKillAmount(e.target.value)} />
          </div>
        </div>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {registrations.map(r => {
            const rank = ranks[r.player_id] ?? '';
            const kill = kills[r.player_id] ?? '';
            const rankPrize = rankPrizes[r.player_id] ?? '';
            const isTop3 = rank !== '' && Number(rank) >= 1 && Number(rank) <= 3;
            const total = (Number(kill) || 0) * perKill + (Number(rankPrize) || 0);
            return (
              <div key={r.player_id} className="flex items-center justify-between gap-3 rounded-lg border border-border p-2.5">
                <span className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium">
                  {isTop3 && <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                  {r.username}
                  {r.booked_by_player_id && (
                    <span className="text-[10px] text-muted-foreground">(payout → booker)</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    placeholder="Rank"
                    className="w-16"
                    value={rank}
                    onChange={e => setRanks({ ...ranks, [r.player_id]: e.target.value })}
                  />
                  <div className="flex items-center gap-1">
                    <Skull className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Kills"
                      className="w-16"
                      value={kill}
                      onChange={e => setKills({ ...kills, [r.player_id]: e.target.value })}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <IndianRupee className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Rank prize"
                      className="w-20"
                      value={rankPrize}
                      onChange={e => setRankPrizes({ ...rankPrizes, [r.player_id]: e.target.value })}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right text-xs font-semibold text-muted-foreground">
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>
            );
          })}
          {registrations.length === 0 && (
            <p className="text-sm text-muted-foreground">No registered players for this tournament.</p>
          )}
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={uploading}>
            {uploading ? 'Saving...' : 'Save Results'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
