import { HelpCircle, Headset } from 'lucide-react';
import type { SupportFaqItem } from '@/app/lib/types';

export default function QuickReplyMenu({
  faqItems,
  onSelectFaq,
  onEscalate,
  disabled,
}: {
  faqItems: SupportFaqItem[];
  onSelectFaq: (item: SupportFaqItem) => void;
  onEscalate: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 px-1 py-1">
      {faqItems.map(item => (
        <button
          key={item.id}
          type="button"
          disabled={disabled}
          onClick={() => onSelectFaq(item)}
          className="flex items-center gap-2.5 rounded-xl border border-border bg-white px-3.5 py-2.5 text-left text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-60"
        >
          <HelpCircle className="h-4 w-4 shrink-0 text-primary" />
          {item.question}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled}
        onClick={onEscalate}
        className="flex items-center gap-2.5 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-left text-sm font-medium text-primary shadow-sm transition-colors hover:bg-primary/10 disabled:pointer-events-none disabled:opacity-60"
      >
        <Headset className="h-4 w-4 shrink-0" />
        Talk to a human
      </button>
    </div>
  );
}
