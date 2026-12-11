import { useMemo, useState } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadCreatorFeedPosts from '@/actions/loadCreatorFeedPosts';
import castPollVote from '@/actions/castPollVote';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { groupCreatorFeedPosts } from '@/app/lib/creatorFeedPosts';
import PageHeader from '@/app/components/PageHeader';
import CreateFeedPostDialog from '@/app/pages/partner-program/CreateFeedPostDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { initials, formatRelativeTime } from '@/app/lib/format';
import { Vote, Plus, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

export default function CreatorsFeed() {
  const user = useUser();
  const [profile, playerLoading] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [postOpen, setPostOpen] = useState(false);
  const [rows, loading, , refresh] = useLoadAction(
    loadCreatorFeedPosts,
    [],
    { viewerPlayerId: profile?.id ?? null },
    { enabled: !playerLoading },
  );
  const [castVote, voting] = useMutateAction(castPollVote);

  const posts = useMemo(() => groupCreatorFeedPosts(rows ?? []), [rows]);
  const canPost = !!profile?.is_program_partner;

  const handleVote = async (pollId: number, optionId: number) => {
    if (!profile) return;
    try {
      await castVote({ pollId, optionId, playerId: profile.id });
      toast.success('Vote submitted.');
      refresh();
    } catch {
      toast.error('Failed to submit vote.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-8">
      <PageHeader
        title="Creators Feed"
        description="Image posts and polls from admins and approved creators."
        action={
          canPost && (
            <Button onClick={() => setPostOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> New Post
            </Button>
          )
        }
      />

      {loading && <p className="text-sm text-muted-foreground">Loading posts...</p>}

      <div className="space-y-4">
        {posts.map(post => {
          const poll = post.poll;
          const totalVotes = (poll?.options ?? []).reduce((sum, o) => sum + o.vote_count, 0);
          const hasVoted = poll?.my_option_id != null;
          return (
            <Card key={post.id}>
              <CardContent className="p-5">
                <div className="mb-3 flex items-center gap-3">
                  <Avatar className="h-9 w-9">
                    {post.avatar_url && <AvatarImage src={post.avatar_url} />}
                    <AvatarFallback className="bg-primary/10 text-primary">{initials(post.username ?? '')}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{post.username}</p>
                    <p className="text-xs text-muted-foreground">{formatRelativeTime(post.created_at)}</p>
                  </div>
                  {post.author_role === 'admin' && (
                    <Badge variant="outline" className="gap-1 bg-primary/10 text-primary">
                      <ShieldCheck className="h-3 w-3" /> Admin
                    </Badge>
                  )}
                </div>
                {post.caption && <p className="whitespace-pre-line text-sm text-muted-foreground">{post.caption}</p>}
                <img src={post.image_url} alt="" className="mt-3 max-h-96 w-full rounded-lg object-cover" />

                {poll && (
                  <div className="mt-4 rounded-lg border border-border p-4">
                    <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                      <Vote className="h-4 w-4 text-primary" /> {poll.question}
                    </p>
                    <div className="space-y-3">
                      {(poll.options ?? []).map(opt => {
                        const pct = totalVotes > 0 ? Math.round((opt.vote_count / totalVotes) * 100) : 0;
                        const isMine = poll.my_option_id === opt.id;
                        if (hasVoted || poll.status === 'closed') {
                          return (
                            <div key={opt.id} className="space-y-1">
                              <div className="flex items-center justify-between text-sm">
                                <span className={isMine ? 'font-semibold text-primary' : ''}>
                                  {opt.option_text} {isMine && '(Your vote)'}
                                </span>
                                <span className="text-muted-foreground">{pct}%</span>
                              </div>
                              <Progress value={pct} />
                            </div>
                          );
                        }
                        return (
                          <Button
                            key={opt.id}
                            variant="outline"
                            className="w-full justify-start"
                            disabled={voting || !profile}
                            onClick={() => handleVote(poll.id, opt.id)}
                          >
                            {opt.option_text}
                          </Button>
                        );
                      })}
                      <p className="pt-1 text-xs text-muted-foreground">{totalVotes} total votes</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
        {posts.length === 0 && !loading && (
          <div className="flex flex-col items-center gap-2 py-16 text-center text-muted-foreground">
            <ImageIcon className="h-10 w-10" />
            <p>No posts yet. Check back soon.</p>
          </div>
        )}
      </div>

      {canPost && profile && (
        <CreateFeedPostDialog open={postOpen} onOpenChange={setPostOpen} playerId={profile.id} onPosted={refresh} />
      )}
    </div>
  );
}
