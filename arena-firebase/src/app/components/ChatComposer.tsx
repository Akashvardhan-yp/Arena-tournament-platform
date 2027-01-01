import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ChatComposer({
  onSend,
  disabled,
  placeholder,
}: {
  onSend: (text: string) => void | Promise<void>;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setValue('');
    try {
      await onSend(trimmed);
    } catch (error) {
      // Preserve the draft so a transient network or permission failure does not erase it.
      setValue(current => current ? current : trimmed);
      console.error('Support composer send failed:', error);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex items-center gap-2 border-t border-border bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <Input
        value={value}
        onChange={e => setValue(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
          }
        }}
        placeholder={placeholder ?? 'Type a message...'}
        disabled={disabled || sending}
        className="flex-1"
      />
      <Button size="icon" onClick={handleSend} disabled={disabled || sending || !value.trim()}>
        <Send className="h-4 w-4" />
      </Button>
    </div>
  );
}
