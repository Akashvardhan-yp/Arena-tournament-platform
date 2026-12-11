import { action } from '@arena/firebase-data';

function updateContentBlock() {
  return action('updateContentBlock', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE content_blocks SET
        title = {{params.title}},
        subtitle = {{params.subtitle}},
        image_url = {{params.imageUrl}},
        link_url = {{params.linkUrl}},
        is_active = {{params.isActive}}::boolean,
        updated_at = NOW()
      WHERE block_key = {{params.blockKey}}
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default updateContentBlock;
