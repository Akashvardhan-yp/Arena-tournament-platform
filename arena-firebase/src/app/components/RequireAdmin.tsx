import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { sendEmailVerification } from 'firebase/auth';
import { ShieldAlert } from 'lucide-react';
import { useUser } from '@arena/firebase-data';
import { auth } from '@/firebase/config';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

const OWNER_ADMIN_EMAIL = 'akashvardhan2006@gmail.com';

export default function RequireAdmin() {
  const user = useUser();
  const location = useLocation();
  const [sending, setSending] = useState(false);
  const isAdmin = !!user && (
    (user.emailVerified && user.roles?.some(role => ['admin', 'moderator'].includes(role.toLowerCase())))
    || (user.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL && user.emailVerified)
  );
  const path = location.pathname;
  const requiredPermission =
    path === '/admin' ? 'dashboard'
    : path.startsWith('/admin/games') || path.startsWith('/admin/game-modes') ? 'games'
    : path.startsWith('/admin/tournaments') ? 'tournaments'
    : path.startsWith('/admin/tournament-schedules') ? 'tournament_schedules'
    : path.startsWith('/admin/users') ? 'users'
    : path.startsWith('/admin/wallet') ? 'wallet_approvals'
    : path.startsWith('/admin/community') ? 'community'
    : null;
  const hasStaffPermission = !!user?.emailVerified && !!requiredPermission && !!user?.staffPermissions?.includes(requiredPermission);

  if (isAdmin || hasStaffPermission) return <Outlet />;

  const needsVerification = user?.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL && !user.emailVerified;
  const resendVerification = async () => {
    if (!auth.currentUser) return;
    setSending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      toast.success('Verification email sent. Open it, then return to the app.');
    } catch (error: any) {
      toast.error(error?.message || 'Could not send verification email.');
    } finally { setSending(false); }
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
