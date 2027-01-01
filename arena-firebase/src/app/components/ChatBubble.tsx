import { cn } from '@/lib/utils';
import { formatDateTime } from '@/app/lib/format';
import type { MessageSenderType } from '@/app/lib/types';

export default function ChatBubble({
  body,
  senderType,
  senderLabel,
  createdAt,
}: {
  body: string;
  senderType: MessageSenderType;
  senderLabel?: string | null;
  createdAt: string;
}) {
  const isMine = senderType === 'player';
  const isSystem = senderType === 'system';
  const displaySender = senderType === 'admin' || senderType === 'bot'
    ? 'Arena League Support Team'
    : senderType === 'system' ? 'Arena League Support' : senderLabel;

  if (isSystem) {
    return (
      <div className="flex justify-center py-1">
        <span className="rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">{body}</span>
      </div>
    );
  }

  return (
    <div className={cn('flex w-full', isMine ? 'justify-end' : 'justify-start')}>
      <div className={cn('flex max-w-[80%] flex-col gap-1', isMine ? 'items-end' : 'items-start')}>
        {!isMine && displaySender && <span className="px-1 text-[11px] font-medium text-muted-foreground">{displaySender}</span>}
        <div
          className={cn(
            'whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm shadow-sm',
            isMine
              ? 'rounded-br-sm bg-primary text-primary-foreground'
              : 'rounded-bl-sm bg-white text-foreground border border-border',
          )}
        >
          {body}
        </div>
        <span className="px-1 text-[10px] text-muted-foreground">{formatDateTime(createdAt)}</span>
      </div>
    </div>
  );
}
