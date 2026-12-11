import { action } from '@arena/firebase-data';

function createCommunityPost() {
  return action('createCommunityPost', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH new_poll AS (
        INSERT INTO polls (question, created_by)
        SELECT {{params.question}}, {{params.authorEmail}}
        WHERE {{params.question}} IS NOT NULL
        RETURNING id
      ),
      new_poll_options AS (
        INSERT INTO poll_options (poll_id, option_text, sort_order)
        SELECT new_poll.id, opt.option_text, opt.sort_order
        FROM new_poll,
          UNNEST(ARRAY[{{params.optionTexts}}]::text[]) WITH ORDINALITY AS opt(option_text, sort_order)
      )
      INSERT INTO community_posts (author_email, author_name, title, body, image_url, is_pinned, poll_id)
      SELECT
        {{params.authorEmail}}, {{params.authorName}}, {{params.title}}, {{params.body}}, {{params.imageUrl}}, COALESCE({{params.isPinned}}::boolean, FALSE),
        (SELECT id FROM new_poll)
      FROM (SELECT 1) AS dummy;
    `,
  });
}

export default createCommunityPost;
