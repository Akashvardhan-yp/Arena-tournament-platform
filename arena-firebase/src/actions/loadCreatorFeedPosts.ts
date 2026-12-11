import { action } from '@arena/firebase-data';

// Feed of published creator/admin posts (image + optional poll), newest
// first, with per-viewer poll vote already flattened in like
// loadCommunityPosts so the client can group rows into posts with options.
function loadCreatorFeedPosts() {
  return action('loadCreatorFeedPosts', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        cfp.*,
        pl.username,
        pl.avatar_url,
        p.question AS poll_question,
        p.status AS poll_status,
        po.id AS poll_option_id,
        po.option_text AS poll_option_text,
        po.sort_order AS poll_option_sort_order,
        COALESCE(vc.vote_count, 0) AS poll_option_vote_count,
        pv.option_id AS my_poll_option_id
      FROM creator_feed_posts cfp
      JOIN player_profiles pl ON pl.id = cfp.player_id
      LEFT JOIN polls p ON p.id = cfp.poll_id
      LEFT JOIN poll_options po ON po.poll_id = p.id
      LEFT JOIN (
        SELECT option_id, COUNT(*) AS vote_count
        FROM poll_votes
        GROUP BY option_id
      ) vc ON vc.option_id = po.id
      LEFT JOIN poll_votes pv ON pv.poll_id = p.id AND pv.player_id = {{params.viewerPlayerId}}::bigint
      WHERE cfp.status = 'published'
      ORDER BY cfp.created_at DESC, po.sort_order ASC;
    `,
  });
}

export default loadCreatorFeedPosts;
