import { useLoadAction } from '@arena/firebase-data';
import loadAnalyticsOverview from '@/actions/loadAnalyticsOverview';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Trophy, Users, Wallet, ListChecks, Megaphone, Vote, Gift } from 'lucide-react';
import { formatCurrency } from '@/app/lib/format';

type Overview = {
  active_tournaments: number;
  total_players: number;
  pending_wallet_requests: number;
  total_deposits: number;
  total_registrations: number;
  total_community_posts: number;
  active_polls: number;
  active_giveaways: number;
};

export default function AdminDashboard() {
  const [rows, loading]: [Overview[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAnalyticsOverview,
    [],
    {},
  );
  const stats = rows?.[0];

  const cards = [
    { label: 'Active Tournaments', value: stats?.active_tournaments ?? 0, icon: Trophy },
    { label: 'Total Players', value: stats?.total_players ?? 0, icon: Users },
    { label: 'Pending Wallet Requests', value: stats?.pending_wallet_requests ?? 0, icon: Wallet },
    { label: 'Total Registrations', value: stats?.total_registrations ?? 0, icon: ListChecks },
    { label: 'Community Posts', value: stats?.total_community_posts ?? 0, icon: Megaphone },
    { label: 'Active Polls', value: stats?.active_polls ?? 0, icon: Vote },
    { label: 'Active Giveaways', value: stats?.active_giveaways ?? 0, icon: Gift },
  ];

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader title="Admin Dashboard" description="Overview of platform activity." />
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading analytics...</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(c => (
            <Card key={c.label}>
              <CardContent className="flex items-center gap-3 p-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <c.icon className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{c.label}</p>
                  <p className="text-xl font-bold">{c.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
          <Card className="sm:col-span-2 lg:col-span-4">
            <CardContent className="flex items-center gap-3 p-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total Approved Deposits</p>
                <p className="text-xl font-bold">{formatCurrency(stats?.total_deposits ?? 0)}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
