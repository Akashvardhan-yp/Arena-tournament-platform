import { action } from '@arena/firebase-data';

// Generates today's tournament for a single recurring schedule. Safe to call
// repeatedly (e.g. from an hourly UI Bakery automation trigger) because
// tournament_schedule_runs enforces at most one generated tournament per
// schedule per calendar day - if a run already exists for todayDate, this is
// a no-op and returns no row. On Sundays, schedules with
// sunday_special_on_sunday generate a Sunday Special (coin-gated) tournament
// instead of a plain free one.
function generateScheduledTournaments() {
  return action('generateScheduledTournaments', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH sched AS (
        SELECT * FROM tournament_schedules
        WHERE id = {{params.scheduleId}}::int AND is_active = TRUE
      ),
      already_run AS (
        SELECT 1 FROM tournament_schedule_runs
        WHERE schedule_id = {{params.scheduleId}}::int AND run_date = {{params.todayDate}}::date
      ),
      created AS (
        INSERT INTO tournaments (
          game_id, mode_id, title, status, entry_fee, prize_pool, max_participants,
          rules, banner_url, start_time, end_time, is_featured, is_sunday_special, entry_coins
        )
        SELECT
          sched.game_id,
          sched.mode_id,
          sched.title_template || CASE WHEN {{params.isSunday}}::boolean AND sched.sunday_special_on_sunday THEN ' (Sunday Special)' ELSE '' END,
          'upcoming',
          0,
          sched.prize_pool,
          sched.max_participants,
          sched.rules,
          sched.banner_url,
          ({{params.todayDate}}::date + sched.daily_time)::timestamptz,
          NULL,
          sched.is_featured,
          ({{params.isSunday}}::boolean AND sched.sunday_special_on_sunday),
          CASE WHEN {{params.isSunday}}::boolean AND sched.sunday_special_on_sunday THEN sched.sunday_entry_coins ELSE sched.entry_coins END
        FROM sched
        WHERE NOT EXISTS (SELECT 1 FROM already_run)
        RETURNING id
      ),
      logged AS (
        INSERT INTO tournament_schedule_runs (schedule_id, run_date, tournament_id)
        SELECT {{params.scheduleId}}::int, {{params.todayDate}}::date, created.id
        FROM created
        RETURNING id
      )
      SELECT created.id AS tournament_id FROM created;
    `,
  });
}

export default generateScheduledTournaments;
