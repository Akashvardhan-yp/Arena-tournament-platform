import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import loadPartnerProgramVideo from '@/actions/loadPartnerProgramVideo';
import loadPartnerProgramVideoComments from '@/actions/loadPartnerProgramVideoComments';
import recordPartnerProgramVideoView from '@/actions/recordPartnerProgramVideoView';
import togglePartnerProgramVideoLike from '@/actions/togglePartnerProgramVideoLike';
import addPartnerProgramVideoComment from '@/actions/addPartnerProgramVideoComment';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials, formatRelativeTime } from '@/app/lib/format';
import { ThumbsUp, Eye, ChevronLeft, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { PartnerProgramVideo, PartnerProgramVideoComment } from '@/app/lib/types';

export default function PartnerProgramVideoDetail() {
  const { id } = useParams<{ id: string }>();
  const user = useUser();
  const [profile] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');

  const [videos, loading, , refresh]: [PartnerProgramVideo[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadPartnerProgramVideo,
    [] as PartnerProgramVideo[],
    { id, viewerPlayerId: profile?.id ?? null },
  );
  const COMMENTS_PAGE_SIZE = 20;
  const [commentsLimit, setCommentsLimit] = useState(COMMENTS_PAGE_SIZE);
  const [comments, , , refreshComments]: [PartnerProgramVideoComment[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadPartnerProgramVideoComments, [] as PartnerProgramVideoComment[], { videoId: id, limit: commentsLimit, offset: 0 });
  const commentsTotal = Number(comments?.[0]?.total_count ?? 0);

  const [recordView] = useMutateAction(recordPartnerProgramVideoView);
  const [toggleLike, liking] = useMutateAction(togglePartnerProgramVideoLike);
  const [addComment, addingComment] = useMutateAction(addPartnerProgramVideoComment);

  const [comment, setComment] = useState('');
  const viewedRef = useRef(false);

  const video = videos?.[0] ?? null;

  useEffect(() => {
    if (profile && video && !viewedRef.current) {
      viewedRef.current = true;
      recordView({ videoId: video.id, playerId: profile.id }).catch(() => {});
    }
  }, [profile, video, recordView]);

  const handleLike = async () => {
    if (!profile || !video) return;
    try {
      await toggleLike({ videoId: video.id, playerId: profile.id });
      refresh();
    } catch {
      toast.error('Failed to update like.');
    }
  };

  const handleComment = async () => {
    if (!profile || !video || !comment.trim()) return;
    try {
      await addComment({ videoId: video.id, playerId: profile.id, comment: comment.trim() });
      setComment('');
      refreshComments();
      refresh();
    } catch {
      toast.error('Failed to add comment.');
    }
  };

  if (loading) return <div className="p-8 text-sm text-muted-foreground">Loading video...</div>;
  if (!video) return <div className="p-8 text-sm text-muted-foreground">Video not found.</div>;

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <Link to="/partner-program/videos" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Back to videos
      </Link>

      <div className="mb-4 aspect-video w-full overflow-hidden rounded-xl bg-black">
        <video src={video.video_url} controls poster={video.thumbnail_url ?? undefined} className="h-full w-full" />
      </div>

      <h1 className="text-xl font-bold">{video.title}</h1>

      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Avatar className="h-8 w-8">
            {video.avatar_url && <AvatarImage src={video.avatar_url} />}
            <AvatarFallback className="text-xs">{initials(video.username ?? '')}</AvatarFallback>
          </Avatar>
          <div>
            <p className="text-sm font-medium">{video.username}</p>
            <p className="text-xs text-muted-foreground">{formatRelativeTime(video.created_at)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <Eye className="h-4 w-4" /> {video.view_count}
          </span>
          <Button variant={video.liked_by_me ? 'default' : 'outline'} size="sm" disabled={liking || !profile} onClick={handleLike}>
            <ThumbsUp className="mr-1.5 h-4 w-4" /> {video.like_count}
          </Button>
        </div>
      </div>

      {video.description && (
        <Card className="mt-4">
          <CardContent className="p-3 text-sm text-muted-foreground whitespace-pre-wrap">{video.description}</CardContent>
        </Card>
      )}

      <div className="mt-6">
        <h2 className="mb-3 text-sm font-semibold">{video.comment_count} Comments</h2>

        {profile && (
          <div className="mb-4 flex gap-2">
            <Textarea value={comment} onChange={e => setComment(e.target.value)} placeholder="Add a comment..." rows={2} className="flex-1" />
            <Button size="icon" disabled={addingComment || !comment.trim()} onClick={handleComment}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        )}

        <div className="space-y-4">
          {(comments ?? []).map(c => (
            <div key={c.id} className="flex gap-2">
              <Avatar className="h-7 w-7 shrink-0">
                {c.avatar_url && <AvatarImage src={c.avatar_url} />}
                <AvatarFallback className="text-[10px]">{initials(c.username ?? '')}</AvatarFallback>
              </Avatar>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{c.username}</span>
                  <span className="text-xs text-muted-foreground">{formatRelativeTime(c.created_at)}</span>
                </div>
                <p className="text-sm">{c.comment}</p>
              </div>
            </div>
          ))}
          {(comments ?? []).length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}
          {commentsTotal > (comments ?? []).length && (
            <Button variant="outline" size="sm" onClick={() => setCommentsLimit(v => v + COMMENTS_PAGE_SIZE)}>
              Load more comments
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
