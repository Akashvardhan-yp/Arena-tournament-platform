import { useState } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadReferralLeaderboard from '@/actions/loadReferralLeaderboard';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/app/lib/format';
import { Copy, Trophy } from 'lucide-react';
import { toast } from 'sonner';

const monthShift = (m: string, d: number) => { const [y, mo] = m.split('-').map(Number); const dt = new Date(y, mo - 1 + d, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; };

export default function ReferralLeaderboard() {
  const [month, setMonth] = useState<string | null>(null);
  const [data, loading] = useLoadAction<any[]>(loadReferralLeaderboard, [], { month });
  const d = data?.[0];
  const shown = d?.month ?? month ?? '';
  const copy = async () => {
    const link = `${window.location.origin}/?ref=${d?.my_code}`;
    try { await navigator.clipboard.writeText(link); toast.success('Invite link copied.'); } catch { toast.error('Could not copy.'); }
  };
  return (
    <div>
      <PageHeader title="Referral Leaderboard" description="Invite friends. A referral counts once your friend makes a qualifying deposit." />
      {d && (
        <Card className="mb-6 overflow-hidden rounded-3xl border-none bg-brand-gradient text-white shadow-brand">
          <CardContent className="space-y-3 p-6">
            <p className="text-xs text-white/80">Your referral code</p>
            <p className="text-2xl font-bold tracking-wider">{d.my_code}</p>
            <div className="flex items-center justify-between text-sm">
              <span>{d.my_month} this month · {d.my_total} all time</span>
              <Button size="sm" variant="secondary" onClick={copy}><Copy className="mr-1 h-4 w-4" />Copy invite link</Button>
            </div>
          </CardContent>
        </Card>
      )}
      <div className="mb-3 flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => setMonth(monthShift(shown, -1))}>← Prev</Button>
        <span className="text-sm font-semibold">{shown}</span>
        <Button variant="outline" size="sm" disabled={shown >= new Date().toISOString().slice(0, 7)} onClick={() => setMonth(monthShift(shown, 1))}>Next →</Button>
      </div>
      {d && !d.enabled && <p className="mb-3 text-sm text-muted-foreground">The leaderboard is paused right now.</p>}
      {d?.rewards?.length > 0 && (
        <p className="mb-3 text-xs text-muted-foreground">Prizes: {d.rewards.map((r: any) => `#${r.rank} ${formatCurrency(r.reward)}`).join(' · ')} (paid as bonus on the 1st)</p>
      )}
      <Card><CardContent className="divide-y divide-border p-0">
        {loading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
        {!loading && !d?.rows?.length && <p className="p-4 text-sm text-muted-foreground">No qualified referrals yet this month.</p>}
        {d?.rows?.map((r: any) => (
          <div key={r.player_id} className={`flex items-center justify-between p-4 ${r.player_id === d.my_player_id ? 'bg-accent' : ''}`}>
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-sm font-semibold">{r.rank <= 3 ? <Trophy className="h-4 w-4 text-primary" /> : r.rank}</span>
              <span className="font-medium">{r.username}</span>
            </div>
            <span className="text-sm text-muted-foreground">{r.referrals} referrals</span>
          </div>
        ))}
      </CardContent></Card>
    </div>
  );
}
