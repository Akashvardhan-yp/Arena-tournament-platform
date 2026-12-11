import { useMemo } from 'react';
import { useUser, useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadCommunityPosts from '@/actions/loadCommunityPosts';
import castPollVote from '@/actions/castPollVote';
import { useCurrentPlayer } from '@/app/lib/useCurrentPlayer';
import { groupCommunityPosts } from '@/app/lib/communityPosts';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { formatRelativeTime } from '@/app/lib/format';
import { Pin, Megaphone, Vote } from 'lucide-react';
import { toast } from 'sonner';
import type { CommunityPost } from '@/app/lib/types';

export default function Community() {
  const user = useUser();
  const [profile, playerLoading] = useCurrentPlayer(user?.email ?? '', user?.name ?? '');
  const [rows, loading, , refresh] = useLoadAction(
    loadCommunityPosts,
    [],
    { playerId: profile?.id ?? null },
    { enabled: !playerLoading },
  );
  const [castVote, voting] = useMutateAction(castPollVote);

  const posts: CommunityPost[] = useMemo(() => groupCommunityPosts(rows ?? []), [rows]);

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
      <PageHeader title="Community" description="Announcements, updates, and polls from the EsportsArena team." />

      {loading && <p className="text-sm text-muted-foreground">Loading posts...</p>}

      <div className="space-y-4">
        {posts.map(post => {
          const poll = post.poll;
          const totalVotes = (poll?.options ?? []).reduce((sum, o) => sum + o.vote_count, 0);
          const hasVoted = poll?.my_option_id != null;
          return (
            <Card key={post.id} className={post.is_pinned ? 'border-primary/40' : undefined}>
              <CardContent className="p-5">
                <div className="mb-3 flex items-center gap-3">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="bg-primary/10 text-primary">
                      <Megaphone className="h-4 w-4" />
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{post.author_name}</p>
                    <p className="text-xs text-muted-foreground">{formatRelativeTime(post.created_at)}</p>
                  </div>
                  {post.is_pinned && (
                    <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                      <Pin className="h-3 w-3" /> Pinned
                    </span>
                  )}
                </div>
                <h3 className="mb-1 font-bold">{post.title}</h3>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{post.body}</p>
                {post.image_url && (
                  <img src={post.image_url} alt="" className="mt-3 max-h-72 w-full rounded-lg object-cover" />
                )}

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
          <p className="text-sm text-muted-foreground">No community posts yet. Check back soon!</p>
        )}
      </div>
    </div>
  );
}
