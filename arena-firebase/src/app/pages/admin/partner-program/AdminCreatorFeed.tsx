import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllCreatorFeedPostsAdmin from '@/actions/loadAllCreatorFeedPostsAdmin';
import removeCreatorFeedPost from '@/actions/removeCreatorFeedPost';
import AdminPagination from '@/app/components/AdminPagination';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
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
import { Search, Trash2, ShieldCheck } from 'lucide-react';
import type { CreatorFeedPost } from '@/app/lib/types';

type AdminFeedRow = CreatorFeedPost & { total_count: number };

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'published', label: 'Published' },
  { value: 'removed', label: 'Removed' },
];

const PAGE_SIZE = 10;

export default function AdminCreatorFeed() {
  const [status, setStatus] = useState('published');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminFeedRow | null>(null);
  const [reason, setReason] = useState('');

  const [posts, loading, , refresh]: [AdminFeedRow[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadAllCreatorFeedPostsAdmin, [], {
      status: status === 'all' ? null : status,
      search: search.trim() || null,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

  const [removePost, removing] = useMutateAction(removeCreatorFeedPost);
  const totalCount = Number(posts?.[0]?.total_count ?? 0);

  const confirmRemove = async () => {
    if (!target) return;
    try {
      await removePost({ postId: target.id, reason: reason.trim() || null });
      toast.success('Post removed.');
      refresh();
    } catch {
      toast.error('Failed to remove post.');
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
            placeholder="Search by caption or author..."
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

      {loading && <p className="text-sm text-muted-foreground">Loading posts...</p>}
      {!loading && (posts ?? []).length === 0 && <p className="text-sm text-muted-foreground">No posts found.</p>}

      <div className="space-y-3">
        {(posts ?? []).map(p => (
          <Card key={p.id}>
            <CardContent className="flex flex-wrap items-start gap-4 p-4">
              <div className="h-16 w-24 flex-shrink-0 overflow-hidden rounded-md bg-muted">
                <img src={p.image_url} alt="" className="h-full w-full object-cover" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-sm font-semibold">{p.caption || 'No caption'}</p>
                <p className="text-xs text-muted-foreground">
                  by {p.username} &middot; {formatDateTime(p.created_at)}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {p.author_role === 'admin' && (
                    <Badge variant="outline" className="gap-1 bg-primary/10 text-primary">
                      <ShieldCheck className="h-3 w-3" /> Admin
                    </Badge>
                  )}
                  <span
                    className={
                      p.status === 'removed'
                        ? 'rounded-full bg-red-100 px-2 py-0.5 font-medium text-red-700'
                        : 'rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700'
                    }
                  >
                    {p.status}
                  </span>
                </div>
                {p.status === 'removed' && p.removed_reason && (
                  <p className="text-xs text-muted-foreground">Removed reason: {p.removed_reason}</p>
                )}
              </div>
              {p.status !== 'removed' && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={removing}
                  onClick={() => {
                    setTarget(p);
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
            <AlertDialogTitle>Remove this post?</AlertDialogTitle>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              This hides the post and notifies the author. Their Creator/Partner status is not affected.
            </p>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Optional reason / note" rows={3} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemove}>Remove post</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
