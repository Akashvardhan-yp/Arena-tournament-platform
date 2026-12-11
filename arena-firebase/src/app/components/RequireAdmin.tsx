import { Navigate, Outlet } from 'react-router-dom';
import { useUser } from '@arena/firebase-data';
import { ShieldAlert } from 'lucide-react';

export default function RequireAdmin() {
  const user = useUser();
  const isAdmin = user?.roles?.some(r => ['admin', 'moderator'].includes(r.toLowerCase()));

  if (!isAdmin) {
    return (
      <div className="flex h-[70vh] flex-col items-center justify-center gap-3 text-center">
        <ShieldAlert className="h-10 w-10 text-muted-foreground" />
        <p className="text-lg font-semibold">Access restricted</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Only Admins and Moderators can access the control panel. Contact your workspace admin if you believe this is
          a mistake.
        </p>
        <Navigate to="/" replace />
      </div>
    );
  }

  return <Outlet />;
}
