import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import loadTournamentCategories from '@/actions/loadTournamentCategories';
import insertTournamentCategory from '@/actions/insertTournamentCategory';
import updateTournamentCategory from '@/actions/updateTournamentCategory';
import deleteTournamentCategory from '@/actions/deleteTournamentCategory';
import type { TournamentCategory } from '@/app/landing/types';

const emptyDraft = {
  name: '',
  description: '',
  scheduleText: '',
  prizePool: '',
  entryFee: '',
  fairPlayBadge: 'Verified Fair Play',
  icon: 'Trophy',
};

function TournamentCategoriesSection() {
  const [rows, loading, , reload] = useLoadAction(loadTournamentCategories, [], { onlyActive: false });
  const [insert, inserting] = useMutateAction(insertTournamentCategory);
  const [update] = useMutateAction(updateTournamentCategory);
  const [remove] = useMutateAction(deleteTournamentCategory);
  const [drafts, setDrafts] = useState<Record<number, TournamentCategory>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [draft, setDraft] = useState(emptyDraft);

  const categories = (rows as TournamentCategory[]) ?? [];
  const getRow = (row: TournamentCategory) => drafts[row.id] ?? row;
  const updateDraft = (row: TournamentCategory, patch: Partial<TournamentCategory>) => {
    setDrafts(prev => ({ ...prev, [row.id]: { ...getRow(row), ...patch } }));
  };

  const handleSave = async (row: TournamentCategory) => {
    const current = getRow(row);
    setSavingId(row.id);
    try {
      await update({
        id: current.id,
        name: current.name,
        description: current.description,
        scheduleText: current.schedule_text,
        prizePool: current.prize_pool,
        entryFee: current.entry_fee,
        fairPlayBadge: current.fair_play_badge,
        icon: current.icon,
        sortOrder: current.sort_order,
        isActive: current.is_active,
      });
      await reload();
      toast.success('Category saved');
    } finally {
      setSavingId(null);
    }
  };

  const handleAdd = async () => {
    if (!draft.name.trim()) return;
    await insert({ ...draft, sortOrder: categories.length, isActive: true });
    setDraft(emptyDraft);
    await reload();
    toast.success('Category added');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tournament schedule categories</CardTitle>
        <p className="text-sm text-muted-foreground">Daily Free, Sunday Special, Weekly Special, or your own custom categories.</p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading categories…
          </div>
        ) : null}

        {categories.map(row => {
          const current = getRow(row);
          return (
            <div key={row.id} className="space-y-2 rounded-lg border border-border/60 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input value={current.name} placeholder="Category name" onChange={e => updateDraft(row, { name: e.target.value })} />
                <Input value={current.icon} placeholder="Lucide icon name" onChange={e => updateDraft(row, { icon: e.target.value })} />
              </div>
              <Textarea
                value={current.description}
                placeholder="Description"
                onChange={e => updateDraft(row, { description: e.target.value })}
              />
              <div className="grid gap-2 sm:grid-cols-4">
                <Input
                  value={current.schedule_text}
                  placeholder="Schedule (e.g. Every day, 6 PM)"
                  onChange={e => updateDraft(row, { schedule_text: e.target.value })}
                />
                <Input
                  value={current.prize_pool}
                  placeholder="Prize pool"
                  onChange={e => updateDraft(row, { prize_pool: e.target.value })}
                />
                <Input
                  value={current.entry_fee}
                  placeholder="Entry fee"
                  onChange={e => updateDraft(row, { entry_fee: e.target.value })}
                />
                <Input
                  value={current.fair_play_badge}
                  placeholder="Fair play badge text"
                  onChange={e => updateDraft(row, { fair_play_badge: e.target.value })}
                />
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <Switch checked={current.is_active} onCheckedChange={checked => updateDraft(row, { is_active: checked })} />
                  Active
                </div>
                <Button size="sm" variant="secondary" disabled={savingId === row.id} onClick={() => handleSave(row)}>
                  {savingId === row.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={async () => {
                    await remove({ id: row.id });
                    await reload();
                    toast.success('Category removed');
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
            <Input value={draft.name} placeholder="Category name" onChange={e => setDraft({ ...draft, name: e.target.value })} />
            <Input value={draft.icon} placeholder="Lucide icon name" onChange={e => setDraft({ ...draft, icon: e.target.value })} />
          </div>
          <Textarea
            value={draft.description}
            placeholder="Description"
            onChange={e => setDraft({ ...draft, description: e.target.value })}
          />
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              value={draft.scheduleText}
              placeholder="Schedule"
              onChange={e => setDraft({ ...draft, scheduleText: e.target.value })}
            />
            <Input
              value={draft.prizePool}
              placeholder="Prize pool"
              onChange={e => setDraft({ ...draft, prizePool: e.target.value })}
            />
            <Input value={draft.entryFee} placeholder="Entry fee" onChange={e => setDraft({ ...draft, entryFee: e.target.value })} />
            <Input
              value={draft.fairPlayBadge}
              placeholder="Fair play badge"
              onChange={e => setDraft({ ...draft, fairPlayBadge: e.target.value })}
            />
          </div>
          <Button size="sm" disabled={inserting} onClick={handleAdd}>
            {inserting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            Add category
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default TournamentCategoriesSection;
