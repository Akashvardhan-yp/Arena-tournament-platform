import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPartnerProgramVideosAdmin from '@/actions/loadAllPartnerProgramVideosAdmin';
import removePartnerProgramVideo from '@/actions/removePartnerProgramVideo';
import AdminPagination from '@/app/components/AdminPagination';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { formatDateTime } from '@/app/lib/format';
import { toast } from 'sonner';
import { Search, Trash2, Eye, Heart, MessageSquare } from 'lucide-react';

interface AdminVideoRow {
  id: number;
  player_id: number;
  username: string;
  avatar_url: string | null;
  title: string;
  description: string | null;
  video_url: string;
  thumbnail_url: string | null;
  status: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  removed_reason: string | null;
  removed_by: string | null;
  removed_at: string | null;
  uploaded_by_role: 'admin' | 'creator';
  expires_at: string | null;
  created_at: string;
  total_count: number;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'removed', label: 'Removed' },
];

const PAGE_SIZE = 10;

export default function AdminPartnerVideos() {
  const [status, setStatus] = useState('published');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminVideoRow | null>(null);
  const [reason, setReason] = useState('');

  const [videos, loading, , refresh]: [AdminVideoRow[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllPartnerProgramVideosAdmin, [], {
      status: status === 'all' ? null : status,
      search: search.trim() || null,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

  const [removeVideo, removing] = useMutateAction(removePartnerProgramVideo);
  const totalCount = Number(videos?.[0]?.total_count ?? 0);

  const confirmRemove = async () => {
    if (!target) return;
    try {
      await removeVideo({ videoId: target.id, reason: reason.trim() || null });
      toast.success('Video removed.');
      refresh();
    } catch {
      toast.error('Failed to remove video.');
    } finally {
      setTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title or uploader..."
            className="pl-8"
          />
        </div>
        <Select
          value={status}
          onValueChange={v => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading videos...</p>}
      {!loading && (videos ?? []).length === 0 && <p className="text-sm text-muted-foreground">No videos found.</p>}

      <div className="space-y-3">
        {(videos ?? []).map(v => (
          <Card key={v.id}>
            <CardContent className="flex flex-wrap items-start gap-4 p-4">
              <div className="h-16 w-28 flex-shrink-0 overflow-hidden rounded-md bg-muted">
                {v.thumbnail_url && <img src={v.thumbnail_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-semibold">{v.title}</p>
                <p className="text-xs text-muted-foreground">
                  by {v.username} &middot; {formatDateTime(v.created_at)}
                </p>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" /> {v.view_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <Heart className="h-3.5 w-3.5" /> {v.like_count}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="h-3.5 w-3.5" /> {v.comment_count}
                  </span>
                  <span
                    className={
                      v.status === 'removed'
                        ? 'rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700'
                        : 'rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700'
                    }
                  >
                    {v.status}
                  </span>
                  <span
                    className={
                      v.uploaded_by_role === 'admin'
                        ? 'rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary'
                        : 'rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground'
                    }
                  >
                    {v.uploaded_by_role === 'admin' ? 'Admin · Permanent' : 'Creator'}
                  </span>
                </div>
                {v.uploaded_by_role === 'creator' && v.expires_at && (
                  <p className="text-xs text-muted-foreground">Expires {formatDateTime(v.expires_at)}</p>
                )}
                {v.status === 'removed' && v.removed_reason && (
                  <p className="text-xs text-muted-foreground">Removed reason: {v.removed_reason}</p>
                )}
              </div>
              {v.status !== 'removed' && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={removing}
                  onClick={() => {
                    setTarget(v);
                    setReason('');
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <AdminPagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />

      <AlertDialog open={!!target} onOpenChange={o => !o && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove "{target?.title}"?</AlertDialogTitle>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              This hides the video and notifies the uploader. Their Partner Program membership is not affected.
            </p>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Optional reason / note" rows={3} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove}>Remove video</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
