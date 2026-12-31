import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useUser } from '@arena/firebase-data';
import { apiRequest } from '@/firebase/phpApi';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function RequireAdmin() {
  const user = useUser();
  const location = useLocation();
  const [sending, setSending] = useState(false);
  const isAdmin = !!user && !!user.emailVerified
    && user.roles?.some(role => role.toLowerCase() === 'admin');

  const path = location.pathname;
  const requiredPermission =
    path === '/admin' ? 'dashboard'
    : path.startsWith('/admin/games') || path.startsWith('/admin/game-modes') ? 'game'
    : path.startsWith('/admin/tournaments') ? 'tournament'
    : path.startsWith('/admin/tournament-schedules') ? 'tournament_schedule'
    : path.startsWith('/admin/users') ? 'users'
    : path.startsWith('/admin/wallet') ? 'wallet_approvals'
    : path.startsWith('/admin/community') || path.startsWith('/admin/giveaways') ? 'community'
    : path.startsWith('/admin/partner-program') ? 'partner_program'
    : path.startsWith('/admin/affiliate') ? 'video_hub'
    : path.startsWith('/admin/support') ? 'support'
    : path.startsWith('/admin/landing') || path.startsWith('/admin/content')
      || path.startsWith('/admin/platform-terms') || path.startsWith('/admin/app-updates')
      || path.startsWith('/admin/social-media') ? 'website_management'
    : null;
  const hasStaffPermission = !!user?.emailVerified && !!requiredPermission
    && !!user?.staffPermissions?.includes(requiredPermission);

  if (isAdmin || hasStaffPermission) return <Outlet />;

  const needsVerification = !!user && user.roles?.some(role => role.toLowerCase() === 'admin')
    && !user.emailVerified;
  const resendVerification = async () => {
    setSending(true);
    try {
      await apiRequest('auth/resend-verification', { method: 'POST' });
      toast.success('Verification email sent. Open it, then return to the app.');
    } catch (error: any) {
      toast.error(error?.message || 'Could not send verification email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-5 text-center">
      <ShieldAlert className="h-10 w-10 text-muted-foreground" />
      <p className="text-lg font-semibold">Access restricted</p>
      {needsVerification ? (
        <>
          <p className="max-w-sm text-sm text-muted-foreground">Verify the administrator email address before opening the control panel.</p>
          <Button disabled={sending} onClick={resendVerification}>{sending ? 'Sending…' : 'Resend verification email'}</Button>
        </>
      ) : (
        <p className="max-w-sm text-sm text-muted-foreground">This account does not have administrator access or the required staff permission for this section.</p>
      )}
      <Link to="/" className="text-sm font-medium text-primary underline">Back to home</Link>
      {user?.logout && <Button variant="ghost" size="sm" onClick={() => user.logout()}>Sign out</Button>}
    </div>
  );
}
