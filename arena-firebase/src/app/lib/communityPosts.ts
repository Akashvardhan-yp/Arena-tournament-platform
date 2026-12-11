import type { CommunityPost } from '@/app/lib/types';

type CommunityPostRow = CommunityPost & {
  poll_question: string | null;
  poll_option_id: number | null;
  poll_option_text: string | null;
  poll_option_sort_order: number | null;
  poll_option_vote_count: string | number | null;
  my_poll_option_id: number | null;
};

export function groupCommunityPosts(rows: CommunityPostRow[]): CommunityPost[] {
  const map = new Map<number, CommunityPost>();
  for (const r of rows ?? []) {
    if (!map.has(r.id)) {
      map.set(r.id, {
        id: r.id,
        author_email: r.author_email,
        author_name: r.author_name,
        title: r.title,
        body: r.body,
        image_url: r.image_url,
        is_pinned: r.is_pinned,
        poll_id: r.poll_id,
        poll_status: r.poll_status,
        created_at: r.created_at,
        updated_at: r.updated_at,
        poll: r.poll_id
          ? {
              id: r.poll_id,
              question: r.poll_question ?? '',
              status: r.poll_status ?? 'active',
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
