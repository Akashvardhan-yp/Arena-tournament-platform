import { useLoadAction, useUser } from '@arena/firebase-data';
import { Link } from 'react-router-dom';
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
  const user = useUser();
  const isAdmin = !!user && ((user.emailVerified && user.roles?.some(role => ['admin', 'moderator'].includes(role.toLowerCase()))) || (user.email?.trim().toLowerCase() === 'akashvardhan2006@gmail.com' && user.emailVerified));
  const [rows, loading, error]: [Overview[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAnalyticsOverview,
    [],
    {},
    { enabled: isAdmin },
  );
  const stats = rows?.[0];

  if (!isAdmin) {
    const sections = [
      { id: 'games', label: 'Games', href: '/admin/games' },
      { id: 'tournaments', label: 'Tournaments', href: '/admin/tournaments' },
      { id: 'tournament_schedules', label: 'Tournament schedules', href: '/admin/tournament-schedules' },
      { id: 'users', label: 'Users', href: '/admin/users' },
      { id: 'wallet_approvals', label: 'Wallet approvals', href: '/admin/wallet' },
      { id: 'community', label: 'Community', href: '/admin/community' },
    ].filter(section => user?.staffPermissions?.includes(section.id));
    return (
      <div className="mx-auto w-full max-w-6xl p-3 sm:p-4 md:p-8">
        <PageHeader title="Staff Dashboard" description="Open only the management areas assigned to your staff account." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map(section => <Link key={section.id} to={section.href} className="rounded-xl border bg-card p-5 text-sm font-semibold transition-colors hover:bg-accent">{section.label}</Link>)}
        </div>
        {sections.length === 0 && <p className="text-sm text-muted-foreground">No management sections are assigned. Contact the Arena League administrator.</p>}
      </div>
    );
  }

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
    <div className="mx-auto w-full max-w-6xl p-3 sm:p-4 md:p-8">
      <PageHeader title="Admin Dashboard" description="A live overview of activity across Arena League." />
      <div className="mb-5"><Link to="/admin/staff" className="inline-flex items-center rounded-lg border px-4 py-2 text-sm font-semibold transition-colors hover:bg-accent">Manage staff permissions</Link></div>
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading analytics...</p>
      ) : error ? (
        <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">
          Analytics could not be loaded: {error.message}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(c => (
            <Card key={c.label}>
              <CardContent className="flex items-center gap-3 p-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <c.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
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
      <p className="mt-6 text-sm text-muted-foreground">
        Open management sections from the Admin menu in the sidebar. Keeping controls in one place avoids duplicate links and makes the dashboard easier to scan.
      </p>
    </div>
  );
}
