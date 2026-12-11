import { action } from '@arena/firebase-data';

function createGiveaway() {
  return action('createGiveaway', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO giveaways (title, description, prize, image_url, ends_at, created_by)
      SELECT {{params.title}}, {{params.description}}, {{params.prize}}, {{params.imageUrl}}, {{params.endsAt}}::timestamptz, {{params.createdBy}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default createGiveaway;
