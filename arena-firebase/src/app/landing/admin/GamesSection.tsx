import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import loadGames from '@/actions/loadSiteGames';
import insertGame from '@/actions/insertSiteGame';
import updateGame from '@/actions/updateSiteGame';
import deleteGame from '@/actions/deleteSiteGame';
import type { Game } from '@/app/landing/types';

const emptyDraft = { name: '', icon: 'Gamepad2', imageUrl: '', description: '' };

function GamesSection() {
  const [rows, loading, , reload] = useLoadAction(loadGames, [], { onlyActive: false });
  const [insert, inserting] = useMutateAction(insertGame);
  const [update] = useMutateAction(updateGame);
  const [remove] = useMutateAction(deleteGame);
  const [drafts, setDrafts] = useState<Record<number, Game>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [newGame, setNewGame] = useState(emptyDraft);

  const games = (rows as Game[]) ?? [];

  const getRow = (row: Game) => drafts[row.id] ?? row;
  const updateDraft = (row: Game, patch: Partial<Game>) => {
    setDrafts(prev => ({ ...prev, [row.id]: { ...getRow(row), ...patch } }));
  };

  const handleSave = async (row: Game) => {
    const current = getRow(row);
    setSavingId(row.id);
    try {
      await update({
        id: current.id,
        name: current.name,
        icon: current.icon,
        imageUrl: current.image_url,
        description: current.description,
        sortOrder: current.sort_order,
        isActive: current.is_active,
      });
      await reload();
      toast.success('Game saved');
    } finally {
      setSavingId(null);
    }
  };

  const handleAdd = async () => {
    if (!newGame.name.trim()) return;
    await insert({
      name: newGame.name,
      icon: newGame.icon || 'Gamepad2',
      imageUrl: newGame.imageUrl || null,
      description: newGame.description,
      sortOrder: games.length,
      isActive: true,
    });
    setNewGame(emptyDraft);
    await reload();
    toast.success('Game added');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Games showcase</CardTitle>
        <p className="text-sm text-muted-foreground">
          Icon field uses lucide-react icon names, e.g. Gamepad2, Crosshair, Swords, Target.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading games…
          </div>
        ) : null}

        {games.map(row => {
          const current = getRow(row);
          return (
            <div key={row.id} className="space-y-2 rounded-lg border border-border/60 p-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  value={current.name}
                  placeholder="Game name"
                  onChange={e => updateDraft(row, { name: e.target.value })}
                />
                <Input
                  value={current.icon}
                  placeholder="Lucide icon name"
                  onChange={e => updateDraft(row, { icon: e.target.value })}
                />
                <Input
                  value={current.image_url ?? ''}
                  placeholder="Image URL (optional)"
                  onChange={e => updateDraft(row, { image_url: e.target.value })}
                />
              </div>
              <Textarea
                value={current.description}
                placeholder="Short description"
                onChange={e => updateDraft(row, { description: e.target.value })}
              />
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
                    toast.success('Game removed');
                  }}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </div>
          );
        })}

        <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <Input
              value={newGame.name}
              placeholder="Game name"
              onChange={e => setNewGame({ ...newGame, name: e.target.value })}
            />
            <Input
              value={newGame.icon}
              placeholder="Lucide icon name"
              onChange={e => setNewGame({ ...newGame, icon: e.target.value })}
            />
            <Input
              value={newGame.imageUrl}
              placeholder="Image URL (optional)"
              onChange={e => setNewGame({ ...newGame, imageUrl: e.target.value })}
            />
          </div>
          <Textarea
            value={newGame.description}
            placeholder="Short description"
            onChange={e => setNewGame({ ...newGame, description: e.target.value })}
          />
          <Button size="sm" disabled={inserting} onClick={handleAdd}>
            {inserting ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            Add game
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default GamesSection;
