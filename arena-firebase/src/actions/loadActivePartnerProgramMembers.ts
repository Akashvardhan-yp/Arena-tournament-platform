import { action } from '@arena/firebase-data';

// Admin list of players who currently are or were an approved Partner
// Program member (active or suspended), for the suspend/reactivate screen.
function loadActivePartnerProgramMembers() {
  return action('loadActivePartnerProgramMembers', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT p.id AS player_id, p.username, p.user_email, p.avatar_url, p.partner_status,
        COUNT(*) OVER() AS total_count
      FROM player_profiles p
      WHERE p.partner_status IN ('active', 'suspended')
        AND (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        AND ({{params.status}}::text IS NULL OR p.partner_status = {{params.status}}::text)
        AND (COALESCE({{params.search}}, '') = '' OR p.username ILIKE {{ '%' + params.search + '%' }})
      ORDER BY p.username ASC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadActivePartnerProgramMembers;
