import { action } from '@arena/firebase-data';

// Confirms a single free slot instantly (no wallet charge). For Sunday
// Special tournaments, this also collects a fixed ₹1 cash entry fee from the
// player's wallet balance in addition to spending the tournament's
// entry_coins from their coin balance (which excludes expired 28-day coins) -
// both must be sufficient or the booking is rejected. Sunday Special joins
// are additionally capped per day by the player's membership tier (Normal /
// Normal-Basic Pass: 5/day, Pro/Elite Pass: 7/day), tracked in
// sunday_special_join_counters.
function confirmFreeSlotBooking() {
  return action('confirmFreeSlotBooking', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH t AS (
        SELECT t.id, t.title, t.is_sunday_special, t.entry_coins, t.category,
          gm.name AS mode_name, COALESCE(t.team_size_override, gm.team_size, 1) AS team_size,
          CASE WHEN t.is_sunday_special THEN 1 ELSE 0 END::numeric AS cash_fee
        FROM tournaments t
        LEFT JOIN game_modes gm ON gm.id = t.mode_id
        WHERE t.id = {{params.tournamentId}}::int
      ),
      valid_lock AS (
        SELECT 1 FROM slot_locks
        WHERE tournament_id = {{params.tournamentId}}::int
          AND slot_number = {{params.slotNumber}}::int
          AND locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND expires_at > NOW()
      ),
      already_taken AS (
        SELECT 1 FROM registrations
        WHERE tournament_id = {{params.tournamentId}}::int AND slot_number = {{params.slotNumber}}::int
      ),
      coin_balance AS (
        SELECT COALESCE(SUM(amount), 0)::int AS balance FROM coin_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND (amount < 0 OR expires_at IS NULL OR expires_at > NOW())
      ),
      wallet_balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS balance
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      active_sub AS (
        SELECT plan_id FROM arena_pass_subscriptions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND status = 'active' AND current_period_end > NOW()
        ORDER BY current_period_end DESC LIMIT 1
      ),
      my_tier AS (
        SELECT COALESCE((SELECT tier_key FROM arena_pass_plans WHERE id = (SELECT plan_id FROM active_sub)), 'normal') AS tier_key
      ),
      my_creator_status AS (
        SELECT COALESCE(is_approved_creator, FALSE) AS is_approved_creator
        FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      category_ok AS (
        SELECT (
          CASE (SELECT category FROM t)
            WHEN 'sunday_special' THEN (SELECT mode_name FROM t) ILIKE '%battle royale%' AND (SELECT team_size FROM t) = 1
            WHEN 'premium' THEN (SELECT tier_key FROM my_tier) != 'normal'
            WHEN 'challenger' THEN
              ((SELECT mode_name FROM t) ILIKE '%clash squad%' OR (SELECT mode_name FROM t) ILIKE '%lone wolf%')
              AND (SELECT tier_key FROM my_tier) IN ('pro', 'elite')
            WHEN 'elite' THEN (SELECT tier_key FROM my_tier) = 'elite'
            WHEN 'creator' THEN (SELECT is_approved_creator FROM my_creator_status)
            ELSE TRUE
          END
        ) AS ok
      ),
      join_cap AS (
        SELECT COALESCE((SELECT sunday_special_join_cap FROM arena_pass_plans WHERE tier_key = (SELECT tier_key FROM my_tier)), 5) AS value
      ),
      today_joins AS (
        SELECT COALESCE(join_count, 0) AS cnt FROM sunday_special_join_counters
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND join_date = CURRENT_DATE
      ),
      can_book AS (
        SELECT (
          EXISTS (SELECT 1 FROM valid_lock)
          AND NOT EXISTS (SELECT 1 FROM already_taken)
          AND (SELECT ok FROM category_ok)
          AND (
            (SELECT is_sunday_special FROM t) = FALSE
            OR (
              (SELECT balance FROM coin_balance) >= (SELECT entry_coins FROM t)
              AND (SELECT balance FROM wallet_balance) >= (SELECT cash_fee FROM t)
              AND COALESCE((SELECT cnt FROM today_joins), 0) < (SELECT value FROM join_cap)
            )
          )
        ) AS ok
      ),
      spend_coins AS (
        INSERT INTO coin_transactions (player_id, type, amount, reference_note, tournament_id)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_spend', -(SELECT entry_coins FROM t), 'Sunday Special entry', {{params.tournamentId}}::int
        FROM can_book
        WHERE can_book.ok AND (SELECT is_sunday_special FROM t) = TRUE
        RETURNING id
      ),
      spend_cash AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note, tournament_id)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', (SELECT cash_fee FROM t), 'approved', 'Sunday Special entry fee', {{params.tournamentId}}::int
        FROM can_book
        WHERE can_book.ok AND (SELECT is_sunday_special FROM t) = TRUE AND (SELECT cash_fee FROM t) > 0
        RETURNING id
      ),
      bump_join_counter AS (
        INSERT INTO sunday_special_join_counters (player_id, join_date, join_count)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), CURRENT_DATE, 1
        FROM can_book
        WHERE can_book.ok AND (SELECT is_sunday_special FROM t) = TRUE
        ON CONFLICT (player_id, join_date) DO UPDATE SET join_count = sunday_special_join_counters.join_count + 1, updated_at = NOW()
        RETURNING id
      ),
      inserted AS (
        INSERT INTO registrations (tournament_id, player_id, slot_number, team_index, team_slot, in_game_name, booked_by_player_id, amount_paid)
        SELECT
          {{params.tournamentId}}::int,
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          {{params.slotNumber}}::int,
          {{params.teamIndex}}::int,
          {{params.teamSlot}},
          {{params.inGameName}},
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          CASE WHEN (SELECT is_sunday_special FROM t) THEN (SELECT cash_fee FROM t) ELSE 0 END
        FROM can_book
        WHERE can_book.ok
        RETURNING id
      ),
      released AS (
        DELETE FROM slot_locks
        WHERE tournament_id = {{params.tournamentId}}::int
          AND slot_number = {{params.slotNumber}}::int
          AND locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND EXISTS (SELECT 1 FROM can_book WHERE ok)
        RETURNING id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'Registration confirmed', 'You have successfully joined ' || t.title || '.', 'success'
        FROM inserted, t
        RETURNING id
      )
      SELECT (SELECT ok FROM can_book) AS success;
    `,
  });
}

export default confirmFreeSlotBooking;
