import { action } from '@arena/firebase-data';

function loadContentBlocks() {
  return action('loadContentBlocks', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT * FROM content_blocks
      ORDER BY sort_order ASC;
    `,
  });
}

export default loadContentBlocks;
