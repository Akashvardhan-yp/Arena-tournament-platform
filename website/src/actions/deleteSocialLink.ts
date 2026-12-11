import { action } from '@uibakery/data';

function deleteSocialLink() {
  return action('deleteSocialLink', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      DELETE FROM social_links WHERE id = {{params.id}}::int;
    `,
  });
}

export default deleteSocialLink;
