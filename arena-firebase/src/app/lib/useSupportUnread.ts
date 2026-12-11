import { useEffect } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadMyConversation from '@/actions/loadMyConversation';
import type { SupportConversation } from '@/app/lib/types';

const POLL_MS = 30000;

export function useSupportUnread(playerId: number | null | undefined) {
  const [rows, , , refresh]: [SupportConversation[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMyConversation,
    [],
    { playerId: playerId ?? null },
    { enabled: !!playerId },
  );

  useEffect(() => {
    if (!playerId) return;
    const interval = setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [playerId, refresh]);

  return rows?.[0]?.player_unread_count ?? 0;
}
