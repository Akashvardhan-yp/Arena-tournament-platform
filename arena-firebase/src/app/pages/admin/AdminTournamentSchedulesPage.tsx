import { useLoadAction } from '@arena/firebase-data';
import loadAllGames from '@/actions/loadAllGames';
import loadAllGameModes from '@/actions/loadAllGameModes';
import AdminTournamentSchedules from '@/app/components/admin/AdminTournamentSchedules';
import PageHeader from '@/app/components/PageHeader';
import type { Game, GameMode } from '@/app/lib/types';

export default function AdminTournamentSchedulesPage() {
  const [games]: [Game[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadAllGames, [], {});
  const [modes]: [GameMode[], boolean, Error | null, () => Promise<void>] = useLoadAction(loadAllGameModes, [], {});

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      <PageHeader
        title="Tournament Schedules"
        description="Define recurring daily tournament templates once - game, mode, daily time, slots, prize pool, rules, banner - and let generation create today's tournament automatically."
      />
      <AdminTournamentSchedules games={games ?? []} modes={modes ?? []} />
    </div>
  );
}
