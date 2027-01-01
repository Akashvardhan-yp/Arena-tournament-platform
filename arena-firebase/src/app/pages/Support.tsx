import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { AlertCircle, ChevronLeft, LayoutList, Loader2, RefreshCw } from 'lucide-react';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import loadActiveFaqItems from '@/actions/loadActiveFaqItems';
import loadMyConversation from '@/actions/loadMyConversation';
import createMyConversation from '@/actions/createMyConversation';
import loadMessagesByConversation from '@/actions/loadMessagesByConversation';
import sendPlayerMessage from '@/actions/sendPlayerMessage';
import escalateConversation from '@/actions/escalateConversation';
import markConversationReadByPlayer from '@/actions/markConversationReadByPlayer';
import reopenConversationToBot from '@/actions/reopenConversationToBot';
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

  const [faqItems, faqLoading, faqError, refreshFaq]: [SupportFaqItem[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadActiveFaqItems,
    [],
    {},
  );

  const [conversationRows, , , refreshConversation]: [SupportConversation[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMyConversation, [], { playerId: profile?.id ?? null }, { enabled: !!profile });
  const [createConversation] = useMutateAction(createMyConversation);
  const [initializing, setInitializing] = useState(false);
  const attemptedCreate = useRef(false);
  const greetedConversation = useRef<number | null>(null);
  const [actionError, setActionError] = useState('');
  const [sending, setSending] = useState(false);

  const conversation = conversationRows?.[0] ?? null;

  useEffect(() => {
    if (profile && !conversation && !attemptedCreate.current) {
      attemptedCreate.current = true;
      setInitializing(true);
      createConversation({ playerId: profile.id })
        .then(() => refreshConversation())
        .catch(err => {
          console.error('Failed to start conversation:', err);
          attemptedCreate.current = false;
          setActionError('We could not open support right now. Check your connection and try again.');
        })
        .finally(() => setInitializing(false));
    }
  }, [profile, conversation, createConversation, refreshConversation]);

  const [messages, , , refreshMessages]: [SupportMessage[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadMessagesByConversation, [], { conversationId: conversation?.id ?? null }, { enabled: !!conversation });

  const [sendMessage] = useMutateAction(sendPlayerMessage);
  const [escalate, escalating] = useMutateAction(escalateConversation);
  const [markRead] = useMutateAction(markConversationReadByPlayer);
  const [reopenConversation, reopening] = useMutateAction(reopenConversationToBot);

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
    if (conversation && (messages ?? []).length === 0 && greetedConversation.current !== conversation.id) {
      greetedConversation.current = conversation.id;
      const name = profile?.username || user?.name || 'there';
      sendMessage({
        conversationId: conversation.id,
        senderType: 'bot',
        senderLabel: 'Arena League Support Team',
        body: `Hi ${name}! 👋 Welcome to Arena League Support. Choose a topic below, or request a support team member if you need more help.`,
      }).then(() => refreshMessages()).catch(err => {
        greetedConversation.current = null;
        console.error('Failed to send support greeting:', err);
        setActionError('Support could not send its welcome message. Please retry.');
      });
    }
  }, [conversation?.id, messages?.length]);

  const isLive = conversation?.status === 'awaiting_agent';
  const isResolved = conversation?.status === 'resolved';

  const handleSelectFaq = async (item: SupportFaqItem) => {
    if (!conversation || sending) return;
    setSending(true); setActionError('');
    try {
      await sendMessage({ conversationId: conversation.id, senderType: 'player', senderLabel: profile?.username, body: item.question });
      await sendMessage({ conversationId: conversation.id, senderType: 'bot', senderLabel: 'Arena League Support Team', body: item.answer });
      await Promise.all([refreshMessages(), refreshConversation()]);
    } catch (err) {
      console.error('Support FAQ interaction failed:', err);
      setActionError('Your message could not be sent. Please check your connection and try again.');
    } finally { setSending(false); }
  };

  const handleEscalate = async () => {
    if (!conversation || sending || escalating) return;
    setSending(true); setActionError('');
    try {
      await sendMessage({ conversationId: conversation.id, senderType: 'player', senderLabel: profile?.username, body: 'I would like to talk to a human agent.' });
      await escalate({ conversationId: conversation.id });
      await sendMessage({ conversationId: conversation.id, senderType: 'bot', senderLabel: 'Arena League Support Team', body: 'Your request has been sent to the Arena League Support Team. A team member will reply in this chat.' });
      await Promise.all([refreshMessages(), refreshConversation()]);
    } catch (err) {
      console.error('Support escalation failed:', err);
      setActionError('We could not send your request to a support team member. Please try again.');
    } finally { setSending(false); }
  };

  const handleReopen = async () => {
    if (!conversation || reopening) return;
    setActionError('');
    try {
      await reopenConversation({ conversationId: conversation.id });
      greetedConversation.current = null;
      await Promise.all([refreshConversation(), refreshMessages()]);
    } catch (err) {
      console.error('Support conversation reopen failed:', err);
      setActionError('We could not reopen this conversation. Please try again.');
    }
  };

  const handleSendLive = async (text: string) => {
    if (!conversation || sending) return;
    setSending(true); setActionError('');
    try {
      await sendMessage({ conversationId: conversation.id, senderType: 'player', senderLabel: profile?.username, body: text });
      await Promise.all([refreshMessages(), refreshConversation()]);
    } catch (err) {
      console.error('Support message failed:', err);
      setActionError('Your message was not sent. Please try again.');
      throw err;
    } finally { setSending(false); }
  };

  const showMenu = !isLive && !isResolved;

  const retryStartConversation = async () => {
    if (!profile || initializing) return;
    setInitializing(true); setActionError(''); attemptedCreate.current = true;
    try { await createConversation({ playerId: profile.id }); await refreshConversation(); }
    catch (err) { console.error('Support conversation retry failed:', err); attemptedCreate.current = false; setActionError('We could not open support. Please check your connection and try again.'); }
    finally { setInitializing(false); }
  };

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
        {actionError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{actionError}</span><button type="button" className="underline" onClick={() => { setActionError(''); if (!conversation && profile) void retryStartConversation(); else { void refreshConversation(); void refreshMessages(); void refreshFaq(); } }}>Retry</button></div>}
        {faqError && <div role="alert" className="rounded-lg border border-border bg-white p-3 text-xs text-muted-foreground">Support topics could not be loaded. <button type="button" className="ml-1 inline-flex items-center gap-1 underline" onClick={() => refreshFaq()}><RefreshCw className="h-3 w-3" />Retry</button></div>}
        {(!conversation && initializing) && (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        {(messages ?? []).map(m => (
          <ChatBubble key={m.id} body={m.body} senderType={m.sender_type} senderLabel={m.sender_label} createdAt={m.created_at} />
        ))}
        {conversation && hasGreeted && showMenu && menuStage === 'main' && (
          <QuickReplyMenu faqItems={faqItems ?? []} onSelectFaq={handleSelectFaq} onEscalate={handleEscalate} disabled={escalating || sending || faqLoading} />
        )}
        {isResolved && (
          <div className="flex flex-col items-center gap-2 px-1 py-3 text-center">
            <p className="text-xs text-muted-foreground">This conversation has been marked as resolved.</p>
            <Button size="sm" variant="outline" onClick={handleReopen} disabled={reopening}>
              {reopening ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Start a new support conversation
            </Button>
          </div>
        )}
      </div>

      {isLive ? (
        <ChatComposer onSend={handleSendLive} disabled={sending} placeholder="Message Arena League Support..." />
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
