import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Lock, Swords, CalendarClock } from 'lucide-react';

interface LeaderboardLockedProps {
  matchesPlayed: number;
  accountAgeDays: number;
}

const REQUIRED_MATCHES = 5;
const REQUIRED_DAYS = 7;

// Friendly locked screen shown instead of rankings until a player has
// played enough matches and their account is old enough. Clearly explains
// both requirements and shows live progress toward each.
export default function LeaderboardLocked({ matchesPlayed, accountAgeDays }: LeaderboardLockedProps) {
  const matchesProgress = Math.min(100, (matchesPlayed / REQUIRED_MATCHES) * 100);
  const daysProgress = Math.min(100, (accountAgeDays / REQUIRED_DAYS) * 100);

  return (
    <div className="mx-auto max-w-lg p-4 md:p-8">
      <Card>
        <CardContent className="flex flex-col items-center gap-5 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Lock className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Leaderboard Locked</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Keep playing to unlock rankings. You'll need to meet both requirements below, once — after that
              the leaderboard stays open for good.
            </p>
          </div>

          <div className="w-full space-y-4 text-left">
            <div className="rounded-xl border border-border p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Swords className="h-4 w-4 text-primary" />
                  Matches Played
                </div>
                <span className="text-sm font-medium text-muted-foreground">
                  {Math.min(matchesPlayed, REQUIRED_MATCHES)} of {REQUIRED_MATCHES}
                </span>
              </div>
              <Progress value={matchesProgress} />
            </div>

            <div className="rounded-xl border border-border p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  Account Age
                </div>
                <span className="text-sm font-medium text-muted-foreground">
                  {Math.min(accountAgeDays, REQUIRED_DAYS)} of {REQUIRED_DAYS} days
                </span>
              </div>
              <Progress value={daysProgress} />
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Play {Math.max(0, REQUIRED_MATCHES - matchesPlayed)} more match
            {Math.max(0, REQUIRED_MATCHES - matchesPlayed) === 1 ? '' : 'es'} and wait{' '}
            {Math.max(0, REQUIRED_DAYS - accountAgeDays)} more day
            {Math.max(0, REQUIRED_DAYS - accountAgeDays) === 1 ? '' : 's'} as a member to unlock the leaderboard.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
