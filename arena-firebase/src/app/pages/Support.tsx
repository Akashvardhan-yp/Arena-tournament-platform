import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { ChevronLeft, LayoutList, Loader2 } from 'lucide-react';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import loadActiveFaqItems from '@/actions/loadActiveFaqItems';
import loadMyConversation from '@/actions/loadMyConversation';
import createMyConversation from '@/actions/createMyConversation';
import loadMessagesByConversation from '@/actions/loadMessagesByConversation';
import sendPlayerMessage from '@/actions/sendPlayerMessage';
import escalateConversation from '@/actions/escalateConversation';
import markConversationReadByPlayer from '@/actions/markConversationReadByPlayer';
import ChatBubble from '@/app/components/ChatBubble';
import ChatComposer from '@/app/components/ChatComposer';
import QuickReplyMenu from '@/app/components/QuickReplyMenu';
import { Button } from '@/components/ui/button';
import type { SupportConversation, SupportFaqItem, SupportMessage } from '@/app/lib/types';

const POLL_MS = 4000;

export default function Support() {
  const navigate = useNavigate();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');

  const [faqItems]: [SupportFaqItem[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadActiveFaqItems,
    [],
    {},
  );

  const [conversationRows, , , refreshConversation]: [SupportConversation[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMyConversation, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [createConversation] = useMutateAction(createMyConversation);
  const [initializing, setInitializing] = useState(false);
  const attemptedCreate = useRef(false);

  const conversation = conversationRows?.[0] ?? null;

  useEffect(() => {
    if (profile && !conversation && !attemptedCreate.current) {
      attemptedCreate.current = true;
      setInitializing(true);
      createConversation({ playerId: profile.id })
        .then(() => refreshConversation())
        .catch(err => console.error('Failed to start conversation:', err))
        .finally(() => setInitializing(false));
    }
  }, [profile, conversation, createConversation, refreshConversation]);

  const [messages, , , refreshMessages]: [SupportMessage[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMessagesByConversation, [], { conversationId: conversation?.id ?? null }, { enabled: !!conversation });

  const [sendMessage] = useMutateAction(sendPlayerMessage);
  const [escalate, escalating] = useMutateAction(escalateConversation);
  const [markRead] = useMutateAction(markConversationReadByPlayer);

  const [menuStage, setMenuStage] = useState<'main' | 'hidden'>('main');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!conversation) return;
    const interval = setInterval(() => {
      if (document.hidden) return;
      refreshMessages();
      refreshConversation();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [conversation, refreshMessages, refreshConversation]);

  useEffect(() => {
    if (conversation && conversation.player_unread_count > 0) {
      markRead({ conversationId: conversation.id }).then(() => refreshConversation());
    }
  }, [conversation?.id, conversation?.player_unread_count]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages?.length]);

  const hasGreeted = useMemo(() => (messages ?? []).some(m => m.sender_type === 'bot' || m.sender_type === 'player'), [messages]);

  useEffect(() => {
    if (conversation && (messages ?? []).length === 0) {
      const name = profile?.username || user?.name || 'there';
      sendMessage({
        conversationId: conversation.id,
        senderType: 'bot',
        senderLabel: 'Support Bot',
        body: `Hi ${name}! 👋 I'm your support assistant. Choose a topic below, or talk to a human if you need more help.`,
      }).then(() => refreshMessages());
    }
  }, [conversation?.id, messages?.length]);

  const isLive = conversation?.status === 'awaiting_agent';
  const isResolved = conversation?.status === 'resolved';

  const handleSelectFaq = async (item: SupportFaqItem) => {
    if (!conversation) return;
    await sendMessage({ conversationId: conversation.id, senderType: 'player', senderLabel: profile?.username, body: item.question });
    await sendMessage({ conversationId: conversation.id, senderType: 'bot', senderLabel: 'Support Bot', body: item.answer });
    refreshMessages();
    refreshConversation();
  };

  const handleEscalate = async () => {
    if (!conversation) return;
    await sendMessage({
      conversationId: conversation.id,
      senderType: 'player',
      senderLabel: profile?.username,
      body: 'I would like to talk to a human agent.',
    });
    await escalate({ conversationId: conversation.id });
    await sendMessage({
      conversationId: conversation.id,
      senderType: 'bot',
      senderLabel: 'Support Bot',
      body: 'Your request was sent to our support team. An agent will reply here shortly.',
    });
    refreshMessages();
    refreshConversation();
  };

  const handleSendLive = async (text: string) => {
    if (!conversation) return;
    await sendMessage({ conversationId: conversation.id, senderType: 'player', senderLabel: profile?.username, body: text });
    refreshMessages();
    refreshConversation();
  };

  const showMenu = !isLive && !isResolved;

  return (
    <div className="flex h-screen flex-col bg-muted/30 md:h-full">
      <header className="flex items-center gap-3 border-b border-border bg-white px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">Support</p>
          <p className="truncate text-xs text-muted-foreground">
            {isResolved ? 'Conversation resolved' : isLive ? 'Connected with support agent' : 'FAQ Assistant'}
          </p>
        </div>
        {showMenu && (
          <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => setMenuStage('main')}>
            <LayoutList className="h-3.5 w-3.5" />
            Main menu
          </Button>
        )}
      </header>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {(!conversation || initializing) && (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {(messages ?? []).map(m => (
          <ChatBubble key={m.id} body={m.body} senderType={m.sender_type} senderLabel={m.sender_label} createdAt={m.created_at} />
        ))}
        {conversation && hasGreeted && showMenu && menuStage === 'main' && (
          <QuickReplyMenu faqItems={faqItems ?? []} onSelectFaq={handleSelectFaq} onEscalate={handleEscalate} disabled={escalating} />
        )}
        {isResolved && (
          <p className="px-1 py-2 text-center text-xs text-muted-foreground">
            This conversation has been marked as resolved.
          </p>
        )}
      </div>

      {isLive ? (
        <ChatComposer onSend={handleSendLive} placeholder="Message support..." />
      ) : (
        !isResolved && (
          <div className="border-t border-border bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-xs text-muted-foreground">
            Choose an option above, or tap "Talk to a human" for live support.
          </div>
        )
      )}
    </div>
  );
}
