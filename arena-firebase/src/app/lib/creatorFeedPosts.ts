import type { CreatorFeedPost, PollStatus } from '@/app/lib/types';

type CreatorFeedPostRow = CreatorFeedPost & {
  poll_question: string | null;
  poll_status: PollStatus | null;
  poll_option_id: number | null;
  poll_option_text: string | null;
  poll_option_sort_order: number | null;
  poll_option_vote_count: string | number | null;
  my_poll_option_id: number | null;
};

// Flattened SQL rows (one row per poll option, or a single row if no poll)
// come in grouped by post id; this reassembles them into post objects with
// a nested poll.options array, mirroring groupCommunityPosts.
export function groupCreatorFeedPosts(rows: CreatorFeedPostRow[]): CreatorFeedPost[] {
  const map = new Map<number, CreatorFeedPost>();
  for (const r of rows ?? []) {
    if (!map.has(r.id)) {
      map.set(r.id, {
        id: r.id,
        player_id: r.player_id,
        author_role: r.author_role,
        caption: r.caption,
        image_url: r.image_url,
        poll_id: r.poll_id,
        status: r.status,
        removed_by: r.removed_by,
        removed_reason: r.removed_reason,
        removed_at: r.removed_at,
        created_at: r.created_at,
        updated_at: r.updated_at,
        username: r.username,
        avatar_url: r.avatar_url,
        poll: r.poll_id
          ? {
              id: r.poll_id,
              question: r.poll_question ?? '',
              status: (r.poll_status ?? 'active') as PollStatus,
              created_by: null,
              created_at: r.created_at,
              updated_at: r.updated_at,
              my_option_id: r.my_poll_option_id,
              options: [],
            }
          : null,
      });
    }
    const post = map.get(r.id)!;
    if (post.poll && r.poll_option_id) {
      post.poll.options!.push({
        id: r.poll_option_id,
        poll_id: r.poll_id!,
        option_text: r.poll_option_text ?? '',
        sort_order: r.poll_option_sort_order ?? 0,
        vote_count: Number(r.poll_option_vote_count ?? 0),
      });
    }
  }
  return Array.from(map.values());
}
