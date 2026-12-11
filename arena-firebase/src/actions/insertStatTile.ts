import { action } from '@arena/firebase-data';

function insertStatTile() {
  return action('insertStatTile', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      INSERT INTO stat_tiles (value, label, sort_order, is_active)
      SELECT {{params.value}}, {{params.label}}, {{params.sortOrder}}::int, {{params.isActive}}
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default insertStatTile;
