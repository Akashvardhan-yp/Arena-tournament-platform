import { action } from '@arena/firebase-data';

function saveContactInfo() {
  return action('saveContactInfo', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      UPDATE contact_info
      SET support_email = {{params.supportEmail}}, support_phone = {{params.supportPhone}},
        address_line = {{params.addressLine}}, updated_at = NOW()
      WHERE id = {{params.id}}::int
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default saveContactInfo;
