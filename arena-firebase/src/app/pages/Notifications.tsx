import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadNotificationsByPlayer from '@/actions/loadNotificationsByPlayer';
import markNotificationRead from '@/actions/markNotificationRead';
import markAllNotificationsRead from '@/actions/markAllNotificationsRead';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/app/lib/format';
import { Bell, BellRing } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Notification } from '@/app/lib/types';

export default function Notifications() {
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [notifications, loading, , refresh]: [Notification[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadNotificationsByPlayer, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [markRead] = useMutateAction(markNotificationRead);
  const [markAllRead, markingAll] = useMutateAction(markAllNotificationsRead);

  const unreadCount = (notifications ?? []).filter(n => !n.is_read).length;

  const handleMarkAll = async () => {
    if (!profile) return;
    await markAllRead({ playerId: profile.id });
    refresh();
  };

  return (
    <div className="mx-auto max-w-2xl p-4 md:p-8">
      <PageHeader
        title="Notifications"
        description={unreadCount > 0 ? `${unreadCount} unread notifications` : 'You are all caught up.'}
        action={
          unreadCount > 0 && (
            <Button variant="outline" size="sm" onClick={handleMarkAll} disabled={markingAll}>
              Mark all as read
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading notifications...</p>}
          {(notifications ?? []).map(n => (
            <button
              key={n.id}
              onClick={async () => {
                if (!n.is_read) {
                  await markRead({ id: n.id });
                  refresh();
                }
              }}
              className={cn('flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-muted/50', !n.is_read && 'bg-primary/5')}
            >
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                {n.is_read ? <Bell className="h-4 w-4" /> : <BellRing className="h-4 w-4" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn('text-sm', !n.is_read && 'font-semibold')}>{n.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">{formatDate(n.created_at)}</p>
              </div>
              {!n.is_read && <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
            </button>
          ))}
          {notifications?.length === 0 && !loading && (
            <p className="p-6 text-sm text-muted-foreground">No notifications yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
