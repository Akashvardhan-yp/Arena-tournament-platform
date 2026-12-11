import { action } from '@arena/firebase-data';

// Submits a new Partner Program application after the player accepts the
// currently active terms & conditions version. Blocked while the player
// already has a pending or approved application (unique index also
// enforces this server-side).
function submitPartnerProgramApplication() {
  return action('submitPartnerProgramApplication', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH me AS (
        SELECT id FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND user_email = {{ user.email }}
      ),
      active_terms AS (
        SELECT version FROM partner_program_terms WHERE is_active = TRUE LIMIT 1
      )
      INSERT INTO partner_program_applications (
        player_id, channel_name, platform_links, audience_size, pitch, terms_version_accepted
      )
      SELECT me.id, {{params.channelName}}, {{params.platformLinks}}, {{params.audienceSize}}, {{params.pitch}}, active_terms.version
      FROM me, active_terms
      WHERE {{params.termsAccepted}}::boolean = TRUE
        AND NOT EXISTS (
          SELECT 1 FROM partner_program_applications
          WHERE player_id = me.id AND status IN ('pending', 'approved')
        )
      RETURNING id, status;
    `,
  });
}

export default submitPartnerProgramApplication;
