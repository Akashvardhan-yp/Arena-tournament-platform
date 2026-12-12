import { useLoadAction } from '@arena/firebase-data';
import loadAnalyticsOverview from '@/actions/loadAnalyticsOverview';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Trophy, Users, Wallet, ListChecks, Megaphone, Vote, Gift } from 'lucide-react';
import { formatCurrency } from '@/app/lib/format';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowRight, Gamepad2, CalendarClock, Settings, Headset, Store, Clapperboard, FileText } from 'lucide-react';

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
  const [rows, loading, error]: [Overview[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAnalyticsOverview,
    [],
    {},
  );
  const stats = rows?.[0];

  const managementLinks = [
    { label: 'Manage Games', to: '/admin/games', icon: Gamepad2 },
    { label: 'Game Modes', to: '/admin/game-modes', icon: ListChecks },
    { label: 'Tournaments', to: '/admin/tournaments', icon: Trophy },
    { label: 'Tournament Schedules', to: '/admin/tournament-schedules', icon: CalendarClock },
    { label: 'Players & Users', to: '/admin/users', icon: Users },
    { label: 'Wallet Approvals', to: '/admin/wallet', icon: Wallet },
    { label: 'Payment Settings', to: '/admin/payment-settings', icon: Settings },
    { label: 'Community', to: '/admin/community', icon: Megaphone },
    { label: 'Partners & Sponsorship', to: '/admin/partners', icon: Users },
    { label: 'Social Media', to: '/admin/social-media', icon: Settings },
    { label: 'Economy & Rewards', to: '/admin/economy', icon: Settings },
    { label: 'Affiliate Videos', to: '/admin/affiliate', icon: FileText },
    { label: 'Partner Program', to: '/admin/partner-program', icon: Clapperboard },
    { label: 'Partner Program Terms', to: '/admin/partner-program-terms', icon: FileText },
    { label: 'Platform Terms', to: '/admin/platform-terms', icon: FileText },
    { label: 'Giveaways', to: '/admin/giveaways', icon: Gift },
    { label: 'Content', to: '/admin/content', icon: FileText },
    { label: 'Website Management', to: '/admin/landing', icon: Store },
    { label: 'App Updates', to: '/admin/app-updates', icon: Settings },
    { label: 'Support Inbox', to: '/admin/support', icon: Headset },
    { label: 'Coupon Brands', to: '/admin/coupon-brands', icon: Store },
    { label: 'Coupon Orders', to: '/admin/coupon-orders', icon: Store },
    { label: 'Store Categories', to: '/admin/store-categories', icon: Store },
    { label: 'Store Products', to: '/admin/store-products', icon: Store },
    { label: 'Store Orders', to: '/admin/store-orders', icon: Store },
    { label: 'Arena Pass', to: '/admin/arena-pass', icon: Trophy },
  ];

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
      <PageHeader title="Admin Dashboard" description="Overview of platform activity." />
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading analytics...</p>
      ) : error ? (
        <p className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">Analytics could not be loaded: {error.message}</p>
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
      <section className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Management</h2>
            <p className="text-sm text-muted-foreground">Open any admin section directly.</p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {managementLinks.map(item => (
            <Button key={item.to} asChild variant="outline" className="h-auto min-h-12 w-full justify-start gap-3 whitespace-normal px-3 py-3 text-left">
              <Link to={item.to}>
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 text-sm">{item.label}</span>
                <ArrowRight className="h-4 w-4 shrink-0 opacity-60" />
              </Link>
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
