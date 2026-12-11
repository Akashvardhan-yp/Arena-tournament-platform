import { action } from '@arena/firebase-data';

function deleteArenaPassPartnerDeal() {
  return action('deleteArenaPassPartnerDeal', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      DELETE FROM arena_pass_partner_deals WHERE id = {{params.id}}::int AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1;
    `,
  });
}

export default deleteArenaPassPartnerDeal;
