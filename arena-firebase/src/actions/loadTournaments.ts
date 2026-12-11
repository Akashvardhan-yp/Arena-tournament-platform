import { action } from '@arena/firebase-data';

function loadTournaments() {
  return action('loadTournaments', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT
        t.*,
        CASE WHEN LOWER({{ user.role }}) IN ('admin','moderator')
          OR EXISTS (
            SELECT 1 FROM registrations rr
            JOIN player_profiles pp ON pp.id = rr.player_id
            WHERE rr.tournament_id = t.id AND pp.user_email = {{ user.email }}
          ) THEN t.room_id ELSE NULL END AS room_id,
        CASE WHEN LOWER({{ user.role }}) IN ('admin','moderator')
          OR EXISTS (
            SELECT 1 FROM registrations rr
            JOIN player_profiles pp ON pp.id = rr.player_id
            WHERE rr.tournament_id = t.id AND pp.user_email = {{ user.email }}
          ) THEN t.room_password ELSE NULL END AS room_password,
        g.name AS game_name,
        g.slug AS game_slug,
        g.icon_url AS game_icon_url,
        gm.name AS mode_name,
        gm.mode_type AS mode_type,
        gm.team_size AS team_size,
        (SELECT COUNT(*) FROM registrations r WHERE r.tournament_id = t.id) AS registered_count
      FROM tournaments t
      JOIN games g ON g.id = t.game_id
      LEFT JOIN game_modes gm ON gm.id = t.mode_id
      WHERE
        (COALESCE({{params.gameId}}, '') = '' OR t.game_id = {{params.gameId}}::int)
        AND (COALESCE({{params.status}}, '') = '' OR t.status = {{params.status}})
        AND (COALESCE({{params.modeId}}, '') = '' OR t.mode_id = {{params.modeId}}::int)
      ORDER BY t.is_featured DESC, t.start_time ASC NULLS LAST;
    `,
  });
}

export default loadTournaments;
