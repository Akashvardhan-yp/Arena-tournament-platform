import { action } from '@arena/firebase-data';

function loadCommunityPosts() {
  return action('loadCommunityPosts', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        cp.*,
        p.question AS poll_question,
        po.id AS poll_option_id,
        po.option_text AS poll_option_text,
        po.sort_order AS poll_option_sort_order,
        COALESCE(vc.vote_count, 0) AS poll_option_vote_count,
        pv.option_id AS my_poll_option_id,
        p.status AS poll_status
      FROM community_posts cp
      LEFT JOIN polls p ON p.id = cp.poll_id
      LEFT JOIN poll_options po ON po.poll_id = p.id
      LEFT JOIN (
        SELECT option_id, COUNT(*) AS vote_count
        FROM poll_votes
        GROUP BY option_id
      ) vc ON vc.option_id = po.id
      LEFT JOIN poll_votes pv ON pv.poll_id = p.id AND pv.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})::bigint
      ORDER BY cp.is_pinned DESC, cp.created_at DESC, po.sort_order ASC;
    `,
  });
}

export default loadCommunityPosts;
