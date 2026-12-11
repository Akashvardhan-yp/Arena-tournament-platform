import { useEffect } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadAllConversations from '@/actions/loadAllConversations';
import type { SupportConversation } from '@/app/lib/types';

const POLL_MS = 30000;

export function useAdminSupportUnread(enabled: boolean) {
  const [rows, , , refresh]: [SupportConversation[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllConversations,
    [],
    { status: null },
    { enabled },
  );

  useEffect(() => {
    if (!enabled) return;
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [enabled, refresh]);

  return (rows ?? []).reduce((sum, c) => sum + (c.admin_unread_count ?? 0), 0);
}
