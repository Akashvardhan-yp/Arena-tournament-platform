import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useUser } from '@arena/firebase-data';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { useLoadAction } from '@arena/firebase-data';
import loadWalletBalance from '@/actions/loadWalletBalance';
import loadLatestAppVersion from '@/actions/loadLatestAppVersion';
import loadMyAppVersionConfirmation from '@/actions/loadMyAppVersionConfirmation';
import AppUpdateGate from '@/app/components/AppUpdateGate';
import { formatCurrency } from '@/app/lib/format';
import { useSupportUnread } from '@/app/lib/useSupportUnread';
import { useAdminSupportUnread } from '@/app/lib/useAdminSupportUnread';
import { Gamepad2, Home, Swords, BarChart3, Wallet, User, Bell, ShieldCheck, Settings, Rocket, Users, LayoutDashboard, Menu, Headset, Megaphone, Handshake, Share2, Gift, ListTree, QrCode, Image, CalendarClock, ShoppingBag, Ticket, Package, Crown, LogIn, LogOut, UserCog, ChevronsUpDown, Clapperboard, ScrollText, Trophy, Youtube, SlidersHorizontal, Sun, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/app/lib/format';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import PullToRefresh from '@/app/components/PullToRefresh';
import AppLogo from '@/app/components/AppLogo';
import LoadingScreen from '@/app/components/LoadingScreen';
import { Button } from '@/components/ui/button';

const playerNav = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/games', label: 'Games', icon: Gamepad2 },
  { to: '/tournaments', label: 'Tournaments', icon: Swords },
  { to: '/leaderboard', label: 'Leaderboard', icon: BarChart3 },
  { to: '/community', label: 'Community', icon: Megaphone },
  { to: '/partners', label: 'Partners & Sponsorship', icon: Handshake },
  { to: '/social-media', label: 'Social Media & Networks', icon: Share2 },
  { to: '/partner-program', label: 'Partner Program', icon: Clapperboard },
  { to: '/partner-program/feed', label: 'Creators Feed', icon: Image },
  { to: '/giveaways', label: 'Giveaways', icon: Gift },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/referral-leaderboard', label: 'Referral Leaderboard', icon: Trophy },
  { to: '/affiliate', label: 'Affiliate Program', icon: Youtube },
  { to: '/arena-pass', label: 'Arena Pass', icon: Crown },
  { to: '/shop', label: 'Shop', icon: ShoppingBag },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/support', label: 'Support', icon: Headset },
  { to: '/profile', label: 'Profile', icon: User },
];

const adminNav: Array<{ to: string; label: string; icon: typeof LayoutDashboard; end?: boolean; permission?: string; adminOnly?: boolean }> = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true, permission: 'dashboard' },
  { to: '/admin/staff', label: 'Staff Management', icon: UserCog, adminOnly: true },
  { to: '/admin/games', label: 'Games', icon: Gamepad2, permission: 'game' },
  { to: '/admin/game-modes', label: 'Game Modes', icon: ListTree, permission: 'games' },
  { to: '/admin/tournaments', label: 'Tournaments', icon: Swords, permission: 'tournament' },
  { to: '/admin/tournament-schedules', label: 'Tournament Schedules', icon: CalendarClock, permission: 'tournament_schedule' },
  { to: '/admin/users', label: 'Users', icon: Users, permission: 'users' },
  { to: '/admin/wallet', label: 'Wallet Approvals', icon: Wallet, permission: 'wallet_approvals' },
  { to: '/admin/payment-settings', label: 'Payment Settings', icon: QrCode },
  { to: '/admin/coupon-brands', label: 'Coupon Brands', icon: Ticket },
  { to: '/admin/coupon-orders', label: 'Coupon Orders', icon: Ticket },
  { to: '/admin/store-categories', label: 'Store Categories', icon: ListTree },
  { to: '/admin/store-products', label: 'Store Products', icon: Package },
  { to: '/admin/store-orders', label: 'Store Orders', icon: Package },
  { to: '/admin/arena-pass', label: 'Arena Pass', icon: Crown },
  { to: '/admin/community', label: 'Community', icon: Megaphone, permission: 'community' },
  { to: '/admin/partners', label: 'Partners & Sponsorship', icon: Handshake },
  { to: '/admin/social-media', label: 'Social Media & Networks', icon: Share2, permission: 'website_management' },
  { to: '/admin/economy', label: 'Economy & Rewards', icon: SlidersHorizontal },
  { to: '/admin/affiliate', label: 'Affiliate Videos', icon: Youtube, permission: 'video_hub' },
  { to: '/admin/partner-program', label: 'Partner Program', icon: Clapperboard, permission: 'partner_program' },
  { to: '/admin/partner-program-terms', label: 'Partner Program Terms', icon: ScrollText, permission: 'partner_program' },
  { to: '/admin/platform-terms', label: 'Platform Terms', icon: ScrollText, permission: 'website_management' },
  { to: '/admin/landing', label: 'Website Management', icon: Settings, permission: 'website_management' },
  { to: '/admin/giveaways', label: 'Giveaways', icon: Gift, permission: 'community' },
  { to: '/admin/content', label: 'Content', icon: Settings, permission: 'website_management' },
  { to: '/admin/app-updates', label: 'App Updates', icon: Rocket, permission: 'website_management' },
  { to: '/admin/support', label: 'Support Inbox', icon: Headset, permission: 'support' },
];

const primaryMobileNav = playerNav.slice(0, 4);
const moreMobileNav = playerNav.slice(4);

export default function AppLayout() {
  const user = useUser();
  const navigate = useNavigate();
  const isAdmin = !!user && (
    (user.emailVerified && user.roles?.some(r => r.toLowerCase() === 'admin'))
  );
  const staffPermissions = user?.staffPermissions ?? [];
  const isStaff = !isAdmin && !!user?.emailVerified && staffPermissions.length > 0;
  const showAdmin = isAdmin || isStaff;
  const visibleAdminNav = isAdmin ? adminNav : adminNav.filter(item => !item.adminOnly && !!item.permission && staffPermissions.includes(item.permission));
  const [moreOpen, setMoreOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    const saved = window.localStorage.getItem('arena-theme');
    const initial = saved === 'dark' ? 'dark' : 'light';
    setTheme(initial);
    document.documentElement.dataset.theme = initial;
  }, []);
  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem('arena-theme', next);
  };
  const [profile, profileLoading, profileError, , retryProfileSetup] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [balanceRows] = useLoadAction(loadWalletBalance, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const balance = balanceRows?.[0]?.balance ?? 0;
  const supportUnread = useSupportUnread(profile?.id);
  const adminSupportUnread = useAdminSupportUnread(!!isAdmin);

  const [latestVersionRows, latestVersionLoading] = useLoadAction(loadLatestAppVersion, [], {});
  const latestVersion = latestVersionRows?.[0] ?? null;
  const [confirmationRows, confirmationLoading, , refreshConfirmation] = useLoadAction(
    loadMyAppVersionConfirmation,
    [],
    { versionId: latestVersion?.id ?? null, playerId: profile?.id ?? null },
    { enabled: !!latestVersion && !!profile },
  );

  const goTo = (to: string) => {
    setMoreOpen(false);
    navigate(to);
  };

  if (!user?.email) {
    return <SignInRequired />;
  }

  if (profileLoading) {
    return <LoadingScreen />;
  }

  if (!profile && user?.email) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background p-6 text-center">
        <AppLogo size="lg" showWordmark />
        <div className="flex max-w-sm flex-col items-center gap-2">
          <p className="text-lg font-semibold">Finish setting up your Arena League account</p>
          <p className="text-sm text-muted-foreground">
            You are signed in, but your player profile could not be saved. Check your internet connection and retry.
          </p>
          {profileError?.message && (
            <p className="break-words text-xs text-destructive">{profileError.message}</p>
          )}
        </div>
        <Button onClick={retryProfileSetup}>Retry account setup</Button>
        <Button variant="outline" onClick={() => user.logout?.()}>Sign out</Button>
      </div>
    );
  }

  if (!showAdmin && profile && latestVersion && !latestVersionLoading && !confirmationLoading && !confirmationRows?.[0]) {
    return (
      <AppUpdateGate
        version={latestVersion}
        playerId={profile.id}
        onConfirmed={() => refreshConfirmation()}
      />
    );
  }

  return (
    <div className="app-shell flex h-screen min-h-0 overflow-hidden bg-background">
      <aside className="hidden w-60 shrink-0 flex-col overflow-y-auto border-r border-border bg-white md:flex">
        <div className="flex items-center px-5 py-5">
          <AppLogo size="md" />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {playerNav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                  isActive && 'bg-primary/10 text-primary',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.to === '/support' && supportUnread > 0 && (
                <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {supportUnread}
                </span>
              )}
            </NavLink>
          ))}
          {showAdmin && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Admin
              </p>
              {visibleAdminNav.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
                      isActive && 'bg-primary/10 text-primary',
                    )
                  }
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                  {item.to === '/admin/support' && adminSupportUnread > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                      {adminSupportUnread}
                    </span>
                  )}
                </NavLink>
              ))}
            </div>
          )}
        </nav>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-3 border-t border-border px-4 py-4 text-left hover:bg-accent"
            >
              <Avatar className="h-9 w-9">
                <AvatarFallback className="bg-primary/10 text-primary">{initials(user?.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user?.name ?? 'Player'}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              </div>
              {isAdmin && <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />}
              <button type="button" onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent">
                {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
              </button>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => user?.logout?.()}>
              <UserCog className="mr-2 h-4 w-4" /> Switch account
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => user?.logout?.()} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" /> Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-border bg-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden">
          <AppLogo size="md" className="max-w-[190px]" />
          <div className="flex items-center gap-2">
            {profile && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                {formatCurrency(balance)}
              </span>
            )}
            <button type="button" onClick={toggleTheme} aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent">
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
            <NavLink
              to="/notifications"
              className="relative flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </NavLink>
            <NavLink
              to="/profile"
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
              aria-label="Profile"
            >
              <Image className="h-4 w-4" />
            </NavLink>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
              aria-label="More menu"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-hidden">
          <PullToRefresh>
            <Outlet />
          </PullToRefresh>
        </main>
        <nav className="flex items-center justify-around border-t border-border bg-white py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
          {primaryMobileNav.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn('flex flex-col items-center gap-0.5 px-2 py-1 text-xs text-muted-foreground', isActive && 'text-primary')
              }
            >
              <item.icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="relative flex flex-col items-center gap-0.5 px-2 py-1 text-xs text-muted-foreground"
          >
            <Menu className="h-5 w-5" />
            More
            {(supportUnread > 0 || adminSupportUnread > 0) && (
              <span className="absolute right-1 top-0 h-2 w-2 rounded-full bg-primary" />
            )}
          </button>
        </nav>
      </div>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="right"
          className="flex h-[100dvh] max-h-[100dvh] w-[min(88vw,24rem)] max-w-[24rem] flex-col overflow-hidden rounded-none pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader className="shrink-0">
            <SheetTitle>More</SheetTitle>
          </SheetHeader>
          <div
            className="mt-2 min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto overscroll-y-contain touch-pan-y pb-8 pr-1"
            style={{ WebkitOverflowScrolling: 'touch', scrollbarGutter: 'stable' }}
          >
            {moreMobileNav.map(item => (
              <button
                key={item.to}
                type="button"
                onClick={() => goTo(item.to)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <item.icon className="h-4 w-4 text-muted-foreground" />
                {item.label}
                {item.to === '/support' && supportUnread > 0 && (
                  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                    {supportUnread}
                  </span>
                )}
              </button>
            ))}
            {isAdmin && (
              <div className="mt-2 border-t border-border pt-2">
                <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Admin
                </p>
                {visibleAdminNav.map(item => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => goTo(item.to)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <item.icon className="h-4 w-4 text-muted-foreground" />
                    {item.label}
                    {item.to === '/admin/support' && adminSupportUnread > 0 && (
                      <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                        {adminSupportUnread}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-2 border-t border-border pt-2">
              <button
                type="button"
                onClick={() => user?.logout?.()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <UserCog className="h-4 w-4 text-muted-foreground" /> Switch account
              </button>
              <button
                type="button"
                onClick={() => user?.logout?.()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-accent"
              >
                <LogOut className="h-4 w-4" /> Log out
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SignInRequired() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background p-6 text-center">
      <AppLogo size="lg" showWordmark />
      <div className="flex max-w-sm flex-col items-center gap-2">
        <p className="text-lg font-semibold">Sign in required</p>
        <p className="text-sm text-muted-foreground">
          Log in to your workspace account to access your Arena League profile, tournaments, and wallet.
        </p>
      </div>
      <Button onClick={() => window.location.reload()}>
        <LogIn className="mr-2 h-4 w-4" /> Retry sign-in
      </Button>
    </div>
  );
}
