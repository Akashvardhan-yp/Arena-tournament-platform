import { useEffect, useRef, useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { MessageCircle, CheckCircle2, Loader2, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import loadAllConversations from '@/actions/loadAllConversations';
import loadMessagesByConversation from '@/actions/loadMessagesByConversation';
import sendPlayerMessage from '@/actions/sendPlayerMessage';
import assignConversationAdmin from '@/actions/assignConversationAdmin';
import resolveConversation from '@/actions/resolveConversation';
import markConversationReadByAdmin from '@/actions/markConversationReadByAdmin';
import deleteOldResolvedConversations from '@/actions/deleteOldResolvedConversations';
import PageHeader from '@/app/components/PageHeader';
import ChatBubble from '@/app/components/ChatBubble';
import ChatComposer from '@/app/components/ChatComposer';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { initials, formatRelativeTime } from '@/app/lib/format';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { SupportConversation, SupportMessage } from '@/app/lib/types';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'awaiting_agent', label: 'Awaiting agent' },
  { value: 'bot', label: 'Bot session' },
  { value: 'resolved', label: 'Resolved' },
];

const STATUS_LABEL: Record<string, string> = {
  bot: 'FAQ Bot',
  awaiting_agent: 'Awaiting agent',
  resolved: 'Resolved',
};

export default function AdminSupport() {
  const user = useUser();
  const [status, setStatus] = useState('awaiting_agent');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [conversations, loading, , refreshList]: [SupportConversation[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllConversations, [], { status: status === 'all' ? null : status });

  const selected = (conversations ?? []).find(c => c.id === selectedId) ?? null;

  const [messages, , , refreshMessages]: [SupportMessage[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMessagesByConversation, [], { conversationId: selectedId ?? null }, { enabled: !!selectedId });

  const [sendMessage, sending] = useMutateAction(sendPlayerMessage);
  const [assignAdmin] = useMutateAction(assignConversationAdmin);
  const [resolve, resolving] = useMutateAction(resolveConversation);
  const [markRead] = useMutateAction(markConversationReadByAdmin);
  const [cleanupOldResolved] = useMutateAction(deleteOldResolvedConversations);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return;
      refreshList();
      if (selectedId) refreshMessages();
    }, 8000);
    return () => clearInterval(interval);
  }, [selectedId, refreshList, refreshMessages]);

  // Auto-remove chats that have been resolved for more than 3 days.
  useEffect(() => {
    cleanupOldResolved({}).then(() => refreshList());
  }, []);

  useEffect(() => {
    if (selected && selected.admin_unread_count > 0) {
      markRead({ conversationId: selected.id }).then(() => refreshList());
    }
  }, [selected?.id, selected?.admin_unread_count]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages?.length]);

  const handleReply = async (text: string) => {
    if (!selected) return;
    await assignAdmin({ conversationId: selected.id, adminEmail: user?.email ?? '' });
    await sendMessage({
      conversationId: selected.id,
      senderType: 'admin',
      senderLabel: user?.name || 'Support Agent',
      body: text,
    });
    refreshMessages();
    refreshList();
  };

  const handleResolve = async () => {
    if (!selected) return;
    await sendMessage({
      conversationId: selected.id,
      senderType: 'system',
      senderLabel: null,
      body: 'This conversation has been marked as resolved by support.',
    });
    await resolve({ conversationId: selected.id });
    toast.success('Conversation resolved.');
    refreshMessages();
    refreshList();
  };

  return (
    <div className="flex h-[calc(100vh-0px)] flex-col p-4 md:h-screen md:p-8">
      <PageHeader
        title="Support Inbox"
        description="Respond to escalated player conversations."
        action={
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to="/admin/support/faq">
              <ListChecks className="h-3.5 w-3.5" /> Manage FAQ
            </Link>
          </Button>
        }
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[320px_1fr]">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div className="border-b border-border p-3">
            <Select value={status} onValueChange={v => setStatus(v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(o => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <CardContent className="min-h-0 flex-1 overflow-y-auto divide-y divide-border p-0">
            {loading && <p className="p-4 text-sm text-muted-foreground">Loading...</p>}
            {(conversations ?? []).map(c => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={cn(
                  'flex w-full items-start gap-3 p-3 text-left transition-colors hover:bg-accent',
                  selectedId === c.id && 'bg-primary/5',
                )}
              >
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-primary">{initials(c.username)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{c.username}</p>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{formatRelativeTime(c.last_message_at)}</span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{c.last_message_preview ?? 'No messages yet'}</p>
                  <span className="mt-1 inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {STATUS_LABEL[c.status] ?? c.status}
                  </span>
                </div>
                {c.admin_unread_count > 0 && (
                  <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {c.admin_unread_count}
                  </span>
                )}
              </button>
            ))}
            {conversations?.length === 0 && !loading && (
              <p className="p-4 text-sm text-muted-foreground">No conversations found.</p>
            )}
          </CardContent>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden">
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
              <MessageCircle className="h-8 w-8" />
              <p className="text-sm">Select a conversation to view messages.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{selected.username}</p>
                  <p className="truncate text-xs text-muted-foreground">{selected.user_email}</p>
                </div>
                {selected.status !== 'resolved' && (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={handleResolve} disabled={resolving}>
                    {resolving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Mark resolved
                  </Button>
                )}
              </div>
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-muted/30 p-4">
                {(messages ?? []).map(m => (
                  <ChatBubble
                    key={m.id}
                    body={m.body}
                    senderType={m.sender_type === 'admin' ? 'player' : m.sender_type === 'player' ? 'bot' : m.sender_type}
                    senderLabel={m.sender_type === 'player' ? selected.username : m.sender_label}
                    createdAt={m.created_at}
                  />
                ))}
              </div>
              {selected.status !== 'resolved' ? (
                <ChatComposer onSend={handleReply} disabled={sending} placeholder="Reply to player..." />
              ) : (
                <div className="border-t border-border p-3 text-center text-xs text-muted-foreground">
                  This conversation is resolved.
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
