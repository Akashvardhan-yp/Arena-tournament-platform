import { useMemo } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import claimDailyCheckIn from '@/actions/claimDailyCheckIn';
import claimDailyQuestReward from '@/actions/claimDailyQuestReward';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import LiquidSphere from '@/app/components/LiquidSphere';
import { CalendarCheck, Swords, Trophy, Flame, Skull } from 'lucide-react';
import { toast } from 'sonner';

type QuestRow = {
  checked_in: boolean;
  checkin_streak: number;
  claimed: boolean;
  claim_pending?: boolean;
  join_count: number;
  win_count: number;
  kill_count: number;
  coin_balance: number;
  reward_coins?: number;
};

const CHECKIN_REWARD = 10;
const JOIN_TIERS: { count: number; reward: number }[] = [
  { count: 1, reward: 5 },
  { count: 3, reward: 10 },
  { count: 5, reward: 15 },
];
const WIN_TIERS: { count: number; reward: number }[] = [
  { count: 1, reward: 5 },
  { count: 3, reward: 10 },
  { count: 5, reward: 15 },
];
const KILL_TIERS: { count: number; reward: number; label: string }[] = [
  { count: 5, reward: 5, label: 'First Blood' },
  { count: 10, reward: 10, label: 'Sharpshooter' },
  { count: 15, reward: 15, label: 'Dominator' },
];
const JOIN_GOAL = JOIN_TIERS[JOIN_TIERS.length - 1].count;
const WIN_GOAL = WIN_TIERS[WIN_TIERS.length - 1].count;
const KILL_GOAL = KILL_TIERS[KILL_TIERS.length - 1].count;
const TOTAL_CLAIM_REWARD = 100;

export default function DailyQuest({
  playerId,
  quest,
  onRefresh,
}: {
  playerId: number;
  quest: QuestRow | null;
  onRefresh: () => void;
}) {
  const [checkIn, checkingIn] = useMutateAction(claimDailyCheckIn);
  const [claimReward, claiming] = useMutateAction(claimDailyQuestReward);

  const checkedIn = quest?.checked_in ?? false;
  const streak = quest?.checkin_streak ?? 0;
  const joinCount = quest?.join_count ?? 0;
  const winCount = quest?.win_count ?? 0;
  const killCount = quest?.kill_count ?? 0;
  const claimed = quest?.claimed ?? false;
  const claimPending = quest?.claim_pending ?? false;
  const coinBalance = quest?.coin_balance ?? 0;
  const checkInReward = Number(quest?.reward_coins ?? CHECKIN_REWARD);

  const joinTaskDone = joinCount >= JOIN_GOAL;
  const winTaskDone = winCount >= WIN_GOAL;
  const killTaskDone = killCount >= KILL_GOAL;
  const canClaim = checkedIn && joinTaskDone && winTaskDone && killTaskDone && !claimed && !claimPending;

  const progressPct = useMemo(() => {
    const parts = [
      checkedIn ? 1 : 0,
      Math.min(1, joinCount / JOIN_GOAL),
      Math.min(1, winCount / WIN_GOAL),
      Math.min(1, killCount / KILL_GOAL),
    ];
    return (parts.reduce((a, b) => a + b, 0) / parts.length) * 100;
  }, [checkedIn, joinCount, winCount, killCount]);

  const handleCheckIn = async () => {
    try {
      const result = await checkIn({ playerId });
      if (result?.alreadyCheckedIn) {
        toast.info('You have already checked in today.');
      } else {
        toast.success(`Checked in! +${Number(result?.coinsAwarded ?? CHECKIN_REWARD)} coins.`);
      }
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Check-in could not be completed. Please try again.');
    }
  };

  const handleClaim = async () => {
    try {
      await claimReward({ playerId });
      toast.success('100 coins have been added to your rewards balance!');
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Reward could not be claimed. Please try again.');
    }
  };

  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Daily Quest</h2>
        <div className="flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
          {coinBalance.toLocaleString()}
        </div>
      </div>

      <Card className="overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-md">
        <CardContent className="flex flex-col gap-6 p-6 md:flex-row md:items-center">
          <div className="flex flex-col items-center gap-2">
            <LiquidSphere percent={progressPct} value={TOTAL_CLAIM_REWARD} caption="coins" />
            <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Flame className="h-3.5 w-3.5" /> {streak}-day streak
            </div>
          </div>

          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/60 p-3 text-center">
              <CalendarCheck className="mx-auto mb-1 h-5 w-5 text-primary" />
              <p className="text-xs font-medium">Check-in</p>
              <p className="mt-1 text-[11px] text-muted-foreground">+{checkInReward} coins</p>
              <Button
                size="sm"
                className="mt-2 w-full"
                disabled={checkedIn || checkingIn}
                onClick={handleCheckIn}
              >
                {checkedIn ? 'Done' : checkingIn ? '...' : 'Go'}
              </Button>
            </div>

            <div className="rounded-xl border border-border bg-muted/60 p-3 text-center">
              <Swords className="mx-auto mb-1 h-5 w-5 text-primary" />
              <p className="text-xs font-medium">Join {JOIN_GOAL} tournaments</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{Math.min(joinCount, JOIN_GOAL)}/{JOIN_GOAL} today</p>
              <Progress value={Math.min(100, (joinCount / JOIN_GOAL) * 100)} className="mt-2 h-1.5 bg-primary/15" />
            </div>

            <div className="rounded-xl border border-border bg-muted/60 p-3 text-center">
              <Trophy className="mx-auto mb-1 h-5 w-5 text-primary" />
              <p className="text-xs font-medium">Finish top 3 in {WIN_GOAL} matches</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{Math.min(winCount, WIN_GOAL)}/{WIN_GOAL} today</p>
              <Progress value={Math.min(100, (winCount / WIN_GOAL) * 100)} className="mt-2 h-1.5 bg-primary/15" />
            </div>

            <div className="rounded-xl border border-border bg-muted/60 p-3 text-center">
              <Skull className="mx-auto mb-1 h-5 w-5 text-primary" />
              <p className="text-xs font-medium">Get {KILL_GOAL} kills</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{Math.min(killCount, KILL_GOAL)}/{KILL_GOAL} today</p>
              <Progress value={Math.min(100, (killCount / KILL_GOAL) * 100)} className="mt-2 h-1.5 bg-primary/15" />
            </div>
          </div>
        </CardContent>

        <div className="grid grid-cols-1 gap-3 border-t border-border p-4 sm:grid-cols-3">
          <TaskTierList
            label="Join tasks"
            icon={<Swords className="h-4 w-4" />}
            tiers={JOIN_TIERS}
            current={joinCount}
            unitLabel="tournament"
            unitLabelPlural="tournaments"
          />
          <TaskTierList
            label="Win tasks"
            icon={<Trophy className="h-4 w-4" />}
            tiers={WIN_TIERS}
            current={winCount}
            unitLabel="top-3 finish"
            unitLabelPlural="top-3 finishes"
          />
          <TaskTierList
            label="Performance & Kill Milestones"
            icon={<Skull className="h-4 w-4" />}
            tiers={KILL_TIERS}
            current={killCount}
            unitLabel="kill"
            unitLabelPlural="kills"
          />
        </div>

        <CardContent className="p-4 pt-0">
          <Button className="w-full bg-brand-gradient text-white hover:opacity-90" disabled={!canClaim || claiming} onClick={handleClaim}>
            {claimed
              ? 'Reward claimed today'
              : claimPending
              ? 'Awaiting admin approval'
              : claiming
              ? 'Submitting request...'
              : canClaim
              ? `Claim ${TOTAL_CLAIM_REWARD} coins`
              : 'Complete quest to claim'}
          </Button>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Your 100-coin reward is added after the daily objectives are verified. Reward coins expire after 28 days and can only be used to join Sunday Special matches.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function TaskTierList({
  label,
  icon,
  tiers,
  current,
  unitLabel,
  unitLabelPlural,
}: {
  label: string;
  icon: React.ReactNode;
  tiers: { count: number; reward: number; label?: string }[];
  current: number;
  unitLabel: string;
  unitLabelPlural: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted/60 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
        {icon} {label}
      </div>
      <div className="space-y-1.5">
        {tiers.map((tier, idx) => {
          const done = current >= tier.count;
          const name = tier.label ?? `Task ${idx + 1}`;
          return (
            <div key={tier.count} className="flex items-center justify-between text-[11px]">
              <span className={done ? 'text-foreground' : 'text-muted-foreground'}>
                {name}: {tier.count} {tier.count === 1 ? unitLabel : unitLabelPlural} (+{tier.reward} coins)
              </span>
              <span className={done ? 'font-semibold text-emerald-500' : 'text-muted-foreground/70'}>
                {done ? 'Done' : `${current}/${tier.count}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
