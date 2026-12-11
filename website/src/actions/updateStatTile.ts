import { action } from '@arena/firebase-data';

function updateStatTile() {
  return action('updateStatTile', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE stat_tiles
      SET value = {{params.value}}, label = {{params.label}},
        sort_order = {{params.sortOrder}}::int, is_active = {{params.isActive}}
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default updateStatTile;
