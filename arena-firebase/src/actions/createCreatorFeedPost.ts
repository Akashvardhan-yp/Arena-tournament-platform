import { action } from '@arena/firebase-data';

// Creates an image + optional poll post for the Creators Feed. Usable by
// admins/moderators (author_role='admin') and approved creators
// (is_program_partner=TRUE, author_role='creator'). Reuses the existing
// polls/poll_options tables so voting/results logic is shared with
// Community posts.
function createCreatorFeedPost() {
  return action('createCreatorFeedPost', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH me AS (
        SELECT p.id, p.is_program_partner,
          (LOWER({{ user.role }}) IN ('admin', 'moderator')) AS is_admin
        FROM player_profiles p
        WHERE p.id = {{params.playerId}}::int AND p.user_email = {{ user.email }}
      ),
      new_poll AS (
        INSERT INTO polls (question, created_by)
        SELECT {{params.pollQuestion}}, {{ user.email }}
        FROM me
        WHERE {{params.pollQuestion}} IS NOT NULL AND (me.is_admin OR me.is_program_partner = TRUE)
        RETURNING id
      ),
      new_poll_options AS (
        INSERT INTO poll_options (poll_id, option_text, sort_order)
        SELECT new_poll.id, opt.option_text, opt.sort_order
        FROM new_poll,
          UNNEST(ARRAY[{{params.optionTexts}}]::text[]) WITH ORDINALITY AS opt(option_text, sort_order)
      )
      INSERT INTO creator_feed_posts (player_id, author_role, caption, image_url, poll_id)
      SELECT
        me.id, CASE WHEN me.is_admin THEN 'admin' ELSE 'creator' END, {{params.caption}}, {{params.imageUrl}},
        (SELECT id FROM new_poll)
      FROM me
      WHERE (me.is_admin OR me.is_program_partner = TRUE)
      RETURNING id;
    `,
  });
}

export default createCreatorFeedPost;
