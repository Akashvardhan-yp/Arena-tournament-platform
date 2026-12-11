import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMyAffiliateVideos from '@/actions/loadMyAffiliateVideos';
import loadEconomySettings from '@/actions/loadEconomySettings';
import submitAffiliateVideo from '@/actions/submitAffiliateVideo';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { toast } from 'sonner';

export default function Affiliate() {
  const [videos, loading, , refresh] = useLoadAction<any[]>(loadMyAffiliateVideos, [], {});
  const [ecoRows] = useLoadAction<any[]>(loadEconomySettings, [], {});
  const [submit, submitting] = useMutateAction(submitAffiliateVideo);
  const [url, setUrl] = useState('');
  const a = ecoRows?.[0]?.affiliate;

  const onSubmit = async () => {
    try { await submit({ url: url.trim() }); toast.success('Video submitted.'); setUrl(''); refresh(); }
    catch (e: any) { toast.error(e.message || 'Could not submit.'); }
  };
  return (
    <div>
      <PageHeader title="Affiliate Program" description="Make a YouTube video about Arena League and earn based on the views it gains." />
      {a && (
        <Card className="mb-6"><CardContent className="space-y-1 p-5 text-sm">
          <p>Earn <b>{formatCurrency(a.rate_per_1000_views)}</b> per 1,000 views gained during a <b>{a.window_days}-day</b> window starting when your video is approved.</p>
          <p className="text-muted-foreground">Minimum {a.min_views} new views to qualify · up to {formatCurrency(a.max_payout_per_video)} per video · max {a.max_videos_per_user} videos.
            {a.payout_bucket === 'bonus' ? ' Rewards are paid as bonus credit.' : ' Rewards are paid into your withdrawable winnings.'}</p>
          {!a.enabled && <p className="font-medium text-destructive">The program is paused right now.</p>}
        </CardContent></Card>
      )}
      <Card className="mb-6"><CardContent className="flex flex-col gap-3 p-5 sm:flex-row">
        <Input placeholder="Paste your YouTube video link" value={url} onChange={e => setUrl(e.target.value)} />
        <Button onClick={onSubmit} disabled={submitting || !url.trim() || a?.enabled === false}>Submit video</Button>
      </CardContent></Card>
      <Card><CardContent className="divide-y divide-border p-0">
        {loading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
        {!loading && !videos?.length && <p className="p-4 text-sm text-muted-foreground">You haven't submitted a video yet.</p>}
        {videos?.map(v => (
          <div key={v.id} className="space-y-1 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-medium">{v.title || v.url}</p>
              <Badge variant={v.status === 'paid' ? 'default' : 'secondary'}>{v.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {v.window_start ? `Window ${formatDate(v.window_start)} → ${formatDate(v.window_end)} · ` : ''}
              {Math.max(0, (v.views_now || 0) - (v.views_at_start || 0)).toLocaleString()} views gained
              {v.paid_amount ? ` · earned ${formatCurrency(v.paid_amount)}` : ''}
            </p>
          </div>
        ))}
      </CardContent></Card>
    </div>
  );
}
