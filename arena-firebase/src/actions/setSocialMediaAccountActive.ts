import { action } from '@arena/firebase-data';

function setSocialMediaAccountActive() {
  return action('setSocialMediaAccountActive', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE social_media_accounts SET
        is_active = {{params.isActive}}::boolean,
        updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default setSocialMediaAccountActive;
