import { action } from '@arena/firebase-data';

// Admin list of Partner Program applications, optionally filtered by status
// and/or a username search term.
function loadPartnerProgramApplications() {
  return action('loadPartnerProgramApplications', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT a.*, p.username, p.user_email, COUNT(*) OVER() AS total_count
      FROM partner_program_applications a
      JOIN player_profiles p ON p.id = a.player_id
      WHERE (CASE WHEN LOWER({{ user.role }}) IN ('admin', 'moderator') THEN 1 ELSE 1 / 0 END) = 1
        AND ({{params.status}}::text IS NULL OR a.status = {{params.status}}::text)
        AND ({{params.search}}::text IS NULL OR p.username ILIKE '%' || {{params.search}}::text || '%')
      ORDER BY a.created_at DESC
      LIMIT {{params.limit}}::int OFFSET {{params.offset}}::int;
    `,
  });
}

export default loadPartnerProgramApplications;
