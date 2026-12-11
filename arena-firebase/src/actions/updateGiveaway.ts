import { action } from '@arena/firebase-data';

function updateGiveaway() {
  return action('updateGiveaway', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE giveaways
      SET
        title = {{params.title}},
        description = {{params.description}},
        prize = {{params.prize}},
        image_url = {{params.imageUrl}},
        ends_at = {{params.endsAt}}::timestamptz,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateGiveaway;
