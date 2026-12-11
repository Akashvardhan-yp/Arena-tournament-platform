import { action } from '@arena/firebase-data';

function loadStatTiles() {
  return action('loadStatTiles', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM stat_tiles
      WHERE {{params.onlyActive}} IS NOT TRUE OR is_active = TRUE
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadStatTiles;
