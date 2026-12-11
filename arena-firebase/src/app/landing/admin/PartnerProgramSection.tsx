import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import loadPartnerProgram from '@/actions/loadPartnerProgram';
import savePartnerProgram from '@/actions/savePartnerProgram';
import loadPartnerBenefits from '@/actions/loadPartnerBenefits';
import insertPartnerBenefit from '@/actions/insertPartnerBenefit';
import updatePartnerBenefit from '@/actions/updatePartnerBenefit';
import deletePartnerBenefit from '@/actions/deletePartnerBenefit';
import type { PartnerBenefit, PartnerProgram } from '@/app/landing/types';

const emptyBenefit = { icon: 'Handshake', title: '', description: '' };

function PartnerProgramSection() {
  const [programRows, programLoading, , reloadProgram] = useLoadAction(loadPartnerProgram, [], {});
  const [saveProgram, savingProgram] = useMutateAction(savePartnerProgram);
  const [benefitRows, benefitsLoading, , reloadBenefits] = useLoadAction(loadPartnerBenefits, [], { onlyActive: false });
  const [insertBenefit, inserting] = useMutateAction(insertPartnerBenefit);
  const [updateBenefit] = useMutateAction(updatePartnerBenefit);
  const [removeBenefit] = useMutateAction(deletePartnerBenefit);

  const [draft, setDraft] = useState<PartnerProgram | null>(null);
  const program = ((programRows as PartnerProgram[]) ?? [])[0] ?? null;

  useEffect(() => {
    if (program && !draft) {
      setDraft(program);
    }
  }, [program, draft]);

  const [benefitDrafts, setBenefitDrafts] = useState<Record<number, PartnerBenefit>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [newBenefit, setNewBenefit] = useState(emptyBenefit);
  const benefits = (benefitRows as PartnerBenefit[]) ?? [];
  const getBenefit = (row: PartnerBenefit) => benefitDrafts[row.id] ?? row;
  const updateBenefitDraft = (row: PartnerBenefit, patch: Partial<PartnerBenefit>) => {
    setBenefitDrafts(prev => ({ ...prev, [row.id]: { ...getBenefit(row), ...patch } }));
  };

  const handleSaveProgram = async () => {
    if (!draft) return;
    await saveProgram({
      id: draft.id,
      headline: draft.headline,
      description: draft.description,
      ctaLabel: draft.cta_label,
      ctaUrl: draft.cta_url,
    });
    await reloadProgram();
    toast.success('Partner program saved');
  };

  const handleSaveBenefit = async (row: PartnerBenefit) => {
    const current = getBenefit(row);
    setSavingId(row.id);
    try {
      await updateBenefit({
        id: current.id,
        icon: current.icon,
        title: current.title,
        description: current.description,
        sortOrder: current.sort_order,
        isActive: current.is_active,
      });
      await reloadBenefits();
      toast.success('Benefit saved');
    } finally {
      setSavingId(null);
    }
  };

  const handleAddBenefit = async () => {
    if (!newBenefit.title.trim()) return;
    await insertBenefit({ ...newBenefit, sortOrder: benefits.length, isActive: true });
    setNewBenefit(emptyBenefit);
    await reloadBenefits();
    toast.success('Benefit added');
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Partner program (informational)</CardTitle>
          <p className="text-sm text-muted-foreground">
            This section presents benefits and an "Apply Now" call-to-action only; it does not process applications.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {programLoading || !draft ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label>Headline</Label>
                <Input value={draft.headline} onChange={e => setDraft({ ...draft, headline: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>CTA label</Label>
                  <Input value={draft.cta_label} onChange={e => setDraft({ ...draft, cta_label: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>CTA URL</Label>
                  <Input value={draft.cta_url} onChange={e => setDraft({ ...draft, cta_url: e.target.value })} />
                </div>
              </div>
              <Button
                onClick={handleSaveProgram}
                disabled={savingProgram}
                className="bg-brand-gradient text-white shadow-brand hover:opacity-90"
              >
                {savingProgram ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save partner program
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Partner benefits</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {benefitsLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading benefits…
            </div>
          ) : null}
          {benefits.map(row => {
            const current = getBenefit(row);
            return (
              <div key={row.id} className="space-y-2 rounded-lg border border-border/60 p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input value={current.icon} placeholder="Icon" onChange={e => updateBenefitDraft(row, { icon: e.target.value })} />
                  <Input value={current.title} placeholder="Title" onChange={e => updateBenefitDraft(row, { title: e.target.value })} />
                </div>
                <Textarea
                  value={current.description}
                  placeholder="Description"
                  onChange={e => updateBenefitDraft(row, { description: e.target.value })}
                />
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Switch checked={current.is_active} onCheckedChange={checked => updateBenefitDraft(row, { is_active: checked })} />
                    Active
                  </div>
                  <Button size="sm" variant="secondary" disabled={savingId === row.id} onClick={() => handleSaveBenefit(row)}>
                    {savingId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={async () => {
                      await removeBenefit({ id: row.id });
                      await reloadBenefits();
                      toast.success('Benefit removed');
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            );
          })}

          <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={newBenefit.icon}
                placeholder="Icon"
                onChange={e => setNewBenefit({ ...newBenefit, icon: e.target.value })}
              />
              <Input
                value={newBenefit.title}
                placeholder="Title"
                onChange={e => setNewBenefit({ ...newBenefit, title: e.target.value })}
              />
            </div>
            <Textarea
              value={newBenefit.description}
              placeholder="Description"
              onChange={e => setNewBenefit({ ...newBenefit, description: e.target.value })}
            />
            <Button size="sm" disabled={inserting} onClick={handleAddBenefit}>
              {inserting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
              Add benefit
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default PartnerProgramSection;
