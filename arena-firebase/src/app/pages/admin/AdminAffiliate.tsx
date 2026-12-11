import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllAffiliateVideos from '@/actions/loadAllAffiliateVideos';
import reviewAffiliateVideo from '@/actions/reviewAffiliateVideo';
import syncAffiliateViews from '@/actions/syncAffiliateViews';
import saveYoutubeApiKey from '@/actions/saveYoutubeApiKey';
import loadYoutubeKeyStatus from '@/actions/loadYoutubeKeyStatus';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { toast } from 'sonner';

export default function AdminAffiliate() {
  const [videos, , , refresh] = useLoadAction<any[]>(loadAllAffiliateVideos, [], {});
  const [keyRows, , , refreshKey] = useLoadAction<any[]>(loadYoutubeKeyStatus, [], {});
  const [review] = useMutateAction(reviewAffiliateVideo);
  const [sync, syncing] = useMutateAction(syncAffiliateViews);
  const [saveKey] = useMutateAction(saveYoutubeApiKey);
  const [apiKey, setApiKey] = useState('');

  const act = async (id: number, status: 'approved' | 'rejected') => {
    try { await review({ id, status }); toast.success(status === 'approved' ? 'Approved — window started.' : 'Rejected.'); refresh(); }
    catch (e: any) { toast.error(e.message); }
  };
  return (
    <div className="space-y-6">
      <PageHeader title="Affiliate Videos" description="Review submissions and pay out view-based rewards."
        action={<Button variant="outline" disabled={syncing} onClick={async () => { try { await sync({}); toast.success('Views refreshed.'); refresh(); } catch (e: any) { toast.error(e.message); } }}>Refresh views now</Button>} />
      <Card><CardContent className="space-y-3 p-5">
        <p className="text-sm font-medium">YouTube Data API key {keyRows?.[0]?.configured ? <Badge className="ml-2">configured</Badge> : <Badge variant="secondary" className="ml-2">missing</Badge>}</p>
        <div className="flex gap-2">
          <Input type="password" placeholder="Paste a YouTube Data API v3 key" value={apiKey} onChange={e => setApiKey(e.target.value)} />
          <Button disabled={!apiKey.trim()} onClick={async () => { await saveKey({ apiKey: apiKey.trim() }); setApiKey(''); refreshKey(); toast.success('Key saved.'); }}>Save</Button>
        </div>
      </CardContent></Card>
      <Card><CardContent className="divide-y divide-border p-0">
        {!videos?.length && <p className="p-4 text-sm text-muted-foreground">No submissions yet.</p>}
        {videos?.map(v => (
          <div key={v.id} className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{v.title || v.url}</p><p className="text-xs text-muted-foreground">{v.username} · {formatDate(v.created_at)}</p></div>
              <Badge variant="secondary">{v.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{Math.max(0, (v.views_now || 0) - (v.views_at_start || 0)).toLocaleString()} views gained{v.paid_amount ? ` · paid ${formatCurrency(v.paid_amount)}` : ''}
              {' · '}<a className="underline" href={v.url} target="_blank" rel="noreferrer">open</a></p>
            {v.status === 'pending' && (
              <div className="flex gap-2"><Button size="sm" onClick={() => act(v.id, 'approved')}>Approve</Button><Button size="sm" variant="outline" onClick={() => act(v.id, 'rejected')}>Reject</Button></div>
            )}
          </div>
        ))}
      </CardContent></Card>
    </div>
  );
}
