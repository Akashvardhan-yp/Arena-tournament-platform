import { action } from '@arena/firebase-data';

function updateGame() {
  return action('updateGame', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE games
      SET name = {{params.name}}, icon = {{params.icon}}, image_url = {{params.imageUrl}},
        description = {{params.description}}, sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateGame;
