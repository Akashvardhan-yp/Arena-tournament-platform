import { action } from '@arena/firebase-data';

function insertStatTile() {
  return action('insertStatTile', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      INSERT INTO stat_tiles (value, label, sort_order, is_active)
      VALUES ({{params.value}}, {{params.label}}, {{params.sortOrder}}::int, {{params.isActive}});
    `,
  });
}

export default insertStatTile;
