import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import type { FaqItem } from '@/app/landing/types';

type FaqSectionProps = {
  items: FaqItem[];
};

function FaqSection({ items }: FaqSectionProps) {
  if (items.length === 0) return null;

  return (
    <section id="faq" className="bg-neutral-50 py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Frequently Asked Questions</h2>
        </div>

        <Accordion type="single" collapsible className="space-y-3">
          {items.map(item => (
            <AccordionItem
              key={item.id}
              value={String(item.id)}
              className="rounded-xl border border-border/60 bg-white px-4"
            >
              <AccordionTrigger className="text-left text-sm font-semibold text-neutral-900">
                {item.question}
              </AccordionTrigger>
              <AccordionContent className="text-sm text-neutral-500">{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

export default FaqSection;
