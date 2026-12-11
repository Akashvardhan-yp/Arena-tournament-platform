import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { getIcon } from '@/app/landing/icon-map';
import { Handshake } from 'lucide-react';
import type { PartnerProgram, PartnerBenefit } from '@/app/landing/types';

type PartnerProgramSectionProps = {
  program: PartnerProgram | null;
  benefits: PartnerBenefit[];
};

function PartnerProgramSection({ program, benefits }: PartnerProgramSectionProps) {
  if (!program) return null;

  return (
    <section id="partner" className="bg-neutral-50 py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Card className="overflow-hidden border-border/60">
          <CardContent className="grid gap-8 p-8 sm:p-10 md:grid-cols-2 md:items-center">
            <div>
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-gradient text-white">
                <Handshake className="h-6 w-6" />
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-neutral-900">{program.headline}</h2>
              <p className="mt-3 text-sm text-neutral-500">{program.description}</p>
              <Button asChild size="lg" className="mt-6 bg-brand-gradient text-white shadow-brand hover:opacity-90">
                <a href={program.cta_url}>{program.cta_label}</a>
              </Button>
            </div>

            <div className="space-y-4">
              {benefits.map(benefit => {
                const Icon = getIcon(benefit.icon);
                return (
                  <div key={benefit.id} className="flex items-start gap-3 rounded-xl border border-border/60 bg-white p-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-fuchsia-100 text-fuchsia-700">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-neutral-900">{benefit.title}</h4>
                      <p className="mt-0.5 text-sm text-neutral-500">{benefit.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

export default PartnerProgramSection;
