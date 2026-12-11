import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import loadFeaturedTournament from '@/actions/loadFeaturedTournament';
import saveFeaturedTournament from '@/actions/saveFeaturedTournament';
import type { FeaturedTournament } from '@/app/landing/types';

function FeaturedTournamentSection() {
  const [rows, loading, , reload] = useLoadAction(loadFeaturedTournament, [], {});
  const [save, saving] = useMutateAction(saveFeaturedTournament);
  const [draft, setDraft] = useState<FeaturedTournament | null>(null);

  const featured = ((rows as FeaturedTournament[]) ?? [])[0] ?? null;

  useEffect(() => {
    if (featured && !draft) {
      setDraft(featured);
    }
  }, [featured, draft]);

  if (loading || !draft) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tournament…
        </CardContent>
      </Card>
    );
  }

  const handleSave = async () => {
    await save({
      id: draft.id,
      title: draft.title,
      gameName: draft.game_name,
      prizePool: draft.prize_pool,
      entryFee: draft.entry_fee,
      playersJoined: draft.players_joined,
      playersCapacity: draft.players_capacity,
      startsAt: draft.starts_at,
      isLive: draft.is_live,
    });
    await reload();
    toast.success('Featured tournament saved');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Featured / live tournament spotlight</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label>Title</Label>
          <Input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Game name</Label>
            <Input value={draft.game_name} onChange={e => setDraft({ ...draft, game_name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Prize pool</Label>
            <Input value={draft.prize_pool} onChange={e => setDraft({ ...draft, prize_pool: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Entry fee</Label>
            <Input value={draft.entry_fee} onChange={e => setDraft({ ...draft, entry_fee: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Starts at</Label>
            <Input
              value={draft.starts_at}
              placeholder="e.g. Today, 8:00 PM"
              onChange={e => setDraft({ ...draft, starts_at: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Players joined</Label>
            <Input
              type="number"
              value={draft.players_joined}
              onChange={e => setDraft({ ...draft, players_joined: Number(e.target.value) })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Players capacity</Label>
            <Input
              type="number"
              value={draft.players_capacity}
              onChange={e => setDraft({ ...draft, players_capacity: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2">
          <span className="text-sm">Mark as live now</span>
          <Switch checked={draft.is_live} onCheckedChange={checked => setDraft({ ...draft, is_live: checked })} />
        </div>

        <Button onClick={handleSave} disabled={saving} className="bg-brand-gradient text-white shadow-brand hover:opacity-90">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save tournament
        </Button>
      </CardContent>
    </Card>
  );
}

export default FeaturedTournamentSection;
