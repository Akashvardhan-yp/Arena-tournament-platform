import { action } from '@uibakery/data';

function loadContactInfo() {
  return action('loadContactInfo', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      SELECT * FROM contact_info ORDER BY id ASC LIMIT 1;
    `,
  });
}

export default loadContactInfo;
