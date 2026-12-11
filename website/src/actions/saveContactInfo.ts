import { action } from '@arena/firebase-data';

function saveContactInfo() {
  return action('saveContactInfo', 'SQL', {
    datasourceName: 'Tournament Platform DB',
    query: `
      UPDATE contact_info
      SET support_email = {{params.supportEmail}}, support_phone = {{params.supportPhone}},
        address_line = {{params.addressLine}}, updated_at = NOW()
      WHERE id = {{params.id}}::int;
    `,
  });
}

export default saveContactInfo;
