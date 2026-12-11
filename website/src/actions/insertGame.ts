import { action } from '@arena/firebase-data';

function insertGame() {
  return action('insertGame', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO games (name, icon, image_url, description, sort_order, is_active)
      VALUES ({{params.name}}, {{params.icon}}, {{params.imageUrl}}, {{params.description}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertGame;
