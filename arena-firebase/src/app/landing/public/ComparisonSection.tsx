import { Check, X } from 'lucide-react';
import type { ListItem } from '@/app/landing/types';

type ComparisonSectionProps = {
  recommended: ListItem[];
  drawbacks: ListItem[];
};

function ComparisonSection({ recommended, drawbacks }: ComparisonSectionProps) {
  if (recommended.length === 0 && drawbacks.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <div className="mx-auto mb-10 max-w-xl text-center">
        <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">Why Choose Us</h2>
        <p className="mt-2 text-sm text-neutral-500">See how we compare against other tournament platforms.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border-2 border-fuchsia-200 bg-fuchsia-50/50 p-6">
          <h3 className="mb-4 text-lg font-bold text-fuchsia-700">With Us</h3>
          <ul className="space-y-3">
            {recommended.map(item => (
              <li key={item.id} className="flex items-center gap-2.5 text-sm text-neutral-800">
                <Check className="h-4 w-4 shrink-0 text-fuchsia-600" />
                {item.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-border/60 bg-neutral-50 p-6">
          <h3 className="mb-4 text-lg font-bold text-neutral-500">Other Platforms</h3>
          <ul className="space-y-3">
            {drawbacks.map(item => (
              <li key={item.id} className="flex items-center gap-2.5 text-sm text-neutral-500">
                <X className="h-4 w-4 shrink-0 text-neutral-400" />
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default ComparisonSection;
