import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadEconomySettings from '@/actions/loadEconomySettings';
import saveEconomySettings from '@/actions/saveEconomySettings';
import searchPlayersForBonus from '@/actions/searchPlayersForBonus';
import grantBonus from '@/actions/grantBonus';
import closeReferralMonth from '@/actions/closeReferralMonth';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';

type Eco = any;

function Num({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm">{label}</Label>
      <Input type="number" inputMode="decimal" value={Number.isFinite(value) ? value : ''} onChange={e => onChange(parseFloat(e.target.value))} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
const Section = ({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) => (
  <Card><CardContent className="space-y-4 p-5">
    <div><h2 className="text-lg font-semibold">{title}</h2>{desc && <p className="text-sm text-muted-foreground">{desc}</p>}</div>
    <div className="grid gap-4 sm:grid-cols-2">{children}</div>
  </CardContent></Card>
);

export default function AdminEconomy() {
  const [rowsData, loading, loadError, refresh] = useLoadAction<Eco[]>(loadEconomySettings, [], {});
  const [save, saving] = useMutateAction(saveEconomySettings);
  const [search, setSearch] = useState('');
  const [found, setFound] = useState<any[]>([]);
  const [searchPlayers] = useMutateAction(searchPlayersForBonus);
  const [grant, granting] = useMutateAction(grantBonus);
  const [closeMonth, closing] = useMutateAction(closeReferralMonth);
  const [bonusPlayer, setBonusPlayer] = useState<any>(null);
  const [bonusAmt, setBonusAmt] = useState('');
  const [bonusNote, setBonusNote] = useState('');
  const [eco, setEco] = useState<Eco | null>(null);

  useEffect(() => { if (rowsData?.[0]) setEco(rowsData[0]); }, [rowsData]);
  useEffect(() => {
    if (search.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(() => searchPlayers({ search }).then(setFound).catch(() => {}), 300);
    return () => clearTimeout(t);
  }, [search, searchPlayers]);

  if (!eco) {
    return (
      <div className="space-y-4">
        <PageHeader title="Economy & Rewards" description="Manage platform charges, bonuses and reward settings." />
        <Card><CardContent className="space-y-3 p-5 text-sm">
          <p className="font-medium">{loading ? 'Loading economy settings…' : 'Economy settings could not be loaded.'}</p>
          {!loading && <p className="text-muted-foreground">{loadError?.message || 'Check your admin access and Firebase connection, then retry.'}</p>}
          <Button variant="outline" onClick={() => refresh()} disabled={loading}>Retry</Button>
        </CardContent></Card>
      </div>
    );
  }
  const set = (k: string, v: any) => setEco((e: Eco) => ({ ...e, [k]: v }));
  const setIn = (g: string, k: string, v: any) => setEco((e: Eco) => ({ ...e, [g]: { ...e[g], [k]: v } }));
  const rewards: { rank: number; reward: number }[] = eco.referral.leaderboard_rewards;

  const onSave = async () => {
    try { await save({ settings: eco }); toast.success('Economy settings saved.'); refresh(); }
    catch (e: any) { toast.error(e.message || 'Could not save.'); }
  };
  const onGrant = async () => {
    const amount = parseFloat(bonusAmt);
    if (!bonusPlayer || !amount) return toast.error('Pick a player and enter an amount (negative revokes).');
    try { await grant({ playerId: bonusPlayer.id, amount, note: bonusNote || null }); toast.success('Bonus updated.'); setBonusAmt(''); setBonusNote(''); setBonusPlayer(null); setSearch(''); }
    catch (e: any) { toast.error(e.message || 'Failed.'); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Economy & Rewards" description="Every charge, bonus and reward in the app is controlled from here."
        action={<Button onClick={onSave} disabled={saving}>{saving ? 'Saving…' : 'Save all changes'}</Button>} />

      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardContent className="space-y-1 p-4 text-sm">
          <p className="font-semibold">Backend reward operations are not deployed</p>
          <p className="text-xs text-muted-foreground">
            This screen can save economy settings. Granting bonuses, paying referral rewards, deposits, withdrawals and other wallet changes require the secure Firebase Functions backend to be deployed and tested. These operations will not work on the current Spark-only setup; do not promise or issue real-money rewards until this is resolved.
          </p>
        </CardContent>
      </Card>

      <Section title="Charges & limits" desc="Players can withdraw winnings only. Deposits and bonus are never withdrawable.">
        <Num label="Deposit fee (%)" value={eco.deposit_fee_percent} onChange={v => set('deposit_fee_percent', v)} />
        <Num label="Withdrawal fee (%)" value={eco.withdrawal_fee_percent} onChange={v => set('withdrawal_fee_percent', v)} />
        <Num label="Transfer fee (%)" value={eco.transfer_fee_percent} onChange={v => set('transfer_fee_percent', v)} />
        <Num label="Minimum deposit (₹)" value={eco.min_deposit} onChange={v => set('min_deposit', v)} />
        <Num label="Maximum deposit (₹)" value={eco.max_deposit} onChange={v => set('max_deposit', v)} />
        <Num label="Minimum withdrawal (₹)" value={eco.min_withdrawal} onChange={v => set('min_withdrawal', v)} />
        <Num label="Withdrawal cancel window (min)" value={eco.withdrawal_cancel_minutes} onChange={v => set('withdrawal_cancel_minutes', v)} />
        <Num label="Winnings kept after withdrawal (₹)" value={eco.min_balance_after_withdrawal} onChange={v => set('min_balance_after_withdrawal', v)} />
        <Num label="Daily withdrawal amount cap (₹)" value={eco.daily_withdrawal_amount_cap} onChange={v => set('daily_withdrawal_amount_cap', v)} />
        <Num label="Daily withdrawal requests" value={eco.daily_withdrawal_request_cap} onChange={v => set('daily_withdrawal_request_cap', v)} />
      </Section>

      <Section title="Bonus" desc="Bonus credit can be spent on entries but never withdrawn.">
        <Num label="Welcome bonus (₹)" value={eco.bonus.signup_bonus} onChange={v => setIn('bonus', 'signup_bonus', v)} />
        <Num label="Deposit bonus (%)" value={eco.bonus.deposit_bonus_percent} onChange={v => setIn('bonus', 'deposit_bonus_percent', v)} />
        <Num label="Min deposit for bonus (₹)" value={eco.bonus.deposit_bonus_min_deposit} onChange={v => setIn('bonus', 'deposit_bonus_min_deposit', v)} />
        <Num label="Max deposit bonus (₹)" value={eco.bonus.deposit_bonus_max} onChange={v => setIn('bonus', 'deposit_bonus_max', v)} />
        <Num label="Max bonus usable per entry (%)" value={eco.bonus.max_bonus_percent_per_entry} onChange={v => setIn('bonus', 'max_bonus_percent_per_entry', v)} />
      </Section>

      <Section title="Referral rewards" desc="Paid as bonus credit.">
        <Num label="Referrer reward on signup (₹)" value={eco.referral.referrer_signup_reward} onChange={v => setIn('referral', 'referrer_signup_reward', v)} />
        <Num label="New player reward on signup (₹)" value={eco.referral.referred_signup_reward} onChange={v => setIn('referral', 'referred_signup_reward', v)} />
        <Num label="Referrer reward on friend's first deposit (₹)" value={eco.referral.first_deposit_reward} onChange={v => setIn('referral', 'first_deposit_reward', v)} />
        <Num label="Qualifying first deposit (₹)" value={eco.referral.first_deposit_min} onChange={v => setIn('referral', 'first_deposit_min', v)}
          hint="A referral counts on the leaderboard once the friend deposits at least this much." />
        <div className="flex items-center justify-between rounded-lg border border-border p-3 sm:col-span-2">
          <div><Label className="text-sm">Monthly leaderboard</Label><p className="text-xs text-muted-foreground">Top referrers are paid automatically on the 1st of each month.</p></div>
          <Switch checked={eco.referral.leaderboard_enabled} onCheckedChange={v => setIn('referral', 'leaderboard_enabled', v)} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label className="text-sm">Leaderboard prizes</Label>
          {rewards.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-14 text-sm text-muted-foreground">Rank #{r.rank}</span>
              <Input type="number" value={r.reward} onChange={e => setIn('referral', 'leaderboard_rewards', rewards.map((x, j) => j === i ? { ...x, reward: parseFloat(e.target.value) || 0 } : x))} />
              <Button variant="ghost" size="icon" onClick={() => setIn('referral', 'leaderboard_rewards', rewards.filter((_, j) => j !== i).map((x, j) => ({ ...x, rank: j + 1 })))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setIn('referral', 'leaderboard_rewards', [...rewards, { rank: rewards.length + 1, reward: 0 }])}><Plus className="mr-1 h-4 w-4" />Add rank</Button>
        </div>
        <div className="sm:col-span-2">
          <Button variant="outline" size="sm" disabled={closing} onClick={async () => {
            const d = new Date(); d.setMonth(d.getMonth() - 1); const month = d.toISOString().slice(0, 7);
            if (!confirm(`Pay out leaderboard rewards for ${month} now? (Each month can only be paid once.)`)) return;
            try { const r: any = await closeMonth({ month }); toast.success(r?.skipped ? 'That month was already paid.' : 'Rewards paid.'); } catch (e: any) { toast.error(e.message); }
          }}>Pay last month now</Button>
        </div>
      </Section>

      <Section title="Affiliate program (YouTube)" desc="Creators earn per 1,000 views gained within the campaign window.">
        <div className="flex items-center justify-between rounded-lg border border-border p-3 sm:col-span-2">
          <Label className="text-sm">Program enabled</Label>
          <Switch checked={eco.affiliate.enabled} onCheckedChange={v => setIn('affiliate', 'enabled', v)} />
        </div>
        <Num label="Reward per 1,000 views (₹)" value={eco.affiliate.rate_per_1000_views} onChange={v => setIn('affiliate', 'rate_per_1000_views', v)} />
        <Num label="Minimum views to qualify" value={eco.affiliate.min_views} onChange={v => setIn('affiliate', 'min_views', v)} />
        <Num label="Max payout per video (₹)" value={eco.affiliate.max_payout_per_video} onChange={v => setIn('affiliate', 'max_payout_per_video', v)} />
        <Num label="Campaign window (days)" value={eco.affiliate.window_days} onChange={v => setIn('affiliate', 'window_days', v)} />
        <Num label="Max videos per player" value={eco.affiliate.max_videos_per_user} onChange={v => setIn('affiliate', 'max_videos_per_user', v)} />
        <div className="space-y-1.5">
          <Label className="text-sm">Pay reward into</Label>
          <Select value={eco.affiliate.payout_bucket} onValueChange={v => setIn('affiliate', 'payout_bucket', v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="winnings">Winnings (withdrawable)</SelectItem><SelectItem value="bonus">Bonus (spend only)</SelectItem></SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border p-3 sm:col-span-2">
          <Label className="text-sm">Admin must approve each video</Label>
          <Switch checked={eco.affiliate.require_approval} onCheckedChange={v => setIn('affiliate', 'require_approval', v)} />
        </div>
      </Section>

      <Card><CardContent className="space-y-3 p-5">
        <div><h2 className="text-lg font-semibold">Give or revoke bonus</h2><p className="text-sm text-muted-foreground">Use a negative amount to revoke unused bonus.</p></div>
        {bonusPlayer ? (
          <div className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
            <span>{bonusPlayer.username} · {bonusPlayer.user_email}</span>
            <Button variant="ghost" size="sm" onClick={() => setBonusPlayer(null)}>Change</Button>
          </div>
        ) : (
          <div className="space-y-2">
            <Input placeholder="Search player by name or email" value={search} onChange={e => setSearch(e.target.value)} />
            {found.map(f => (
              <button key={f.id} type="button" className="block w-full rounded-md border border-border p-2 text-left text-sm hover:bg-accent" onClick={() => setBonusPlayer(f)}>
                {f.username} <span className="text-muted-foreground">· {f.user_email}</span>
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input type="number" placeholder="Amount (₹)" value={bonusAmt} onChange={e => setBonusAmt(e.target.value)} />
          <Input placeholder="Note (shown to player)" value={bonusNote} onChange={e => setBonusNote(e.target.value)} />
        </div>
        <Button onClick={onGrant} disabled={granting}>Apply bonus</Button>
      </CardContent></Card>
    </div>
  );
}
