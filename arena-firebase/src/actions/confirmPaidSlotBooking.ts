import { action } from '@arena/firebase-data';

// Confirms one or more paid slots in a single atomic transaction: verifies the
// booking player's lock on every requested slot is still valid and none of the
// slots were taken meanwhile, checks the wallet balance covers the discounted
// total, deducts the total in one wallet transaction, and inserts all
// registrations. slotNumbers/teamIndexes/teamSlots/inGameNames are parallel
// arrays (one entry per slot). If couponId is provided, it is validated
// server-side (belongs to the booking player, still available, tournament is
// arena_pass_eligible, and the player's active Arena Pass tier still has
// discounted-entry allowance left this month) and its value is subtracted
// from the total (floor 0). On success the coupon is marked used, a
// redemption row recorded, and one discounted-entry usage row inserted so
// the member's monthly cap (enforced here, not just displayed) stays accurate.
function confirmPaidSlotBooking() {
  return action('confirmPaidSlotBooking', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      WITH slots AS (
        SELECT
          s.slot_number,
          s.team_index,
          s.team_slot,
          s.in_game_name,
          s.player_id
        FROM unnest(
          {{params.slotNumbers}}::int[],
          {{params.teamIndexes}}::int[],
          {{params.teamSlots}}::text[],
          {{params.inGameNames}}::text[],
          {{params.playerIds}}::int[]
        ) AS s(slot_number, team_index, team_slot, in_game_name, player_id)
      ),
      cost AS (
        SELECT t.id, COALESCE(t.entry_fee, 0) AS entry_fee, t.arena_pass_eligible, t.category,
          gm.name AS mode_name, COALESCE(t.team_size_override, gm.team_size, 1) AS team_size
        FROM tournaments t
        LEFT JOIN game_modes gm ON gm.id = t.mode_id
        WHERE t.id = {{params.tournamentId}}::int
      ),
      my_tier AS (
        SELECT COALESCE(
          (SELECT p.tier_key FROM arena_pass_subscriptions s JOIN arena_pass_plans p ON p.id = s.plan_id
            WHERE s.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND s.status = 'active' AND s.current_period_end > NOW()
            ORDER BY s.current_period_end DESC LIMIT 1),
          'normal'
        ) AS tier_key
      ),
      my_creator_status AS (
        SELECT COALESCE(is_approved_creator, FALSE) AS is_approved_creator
        FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      category_ok AS (
        SELECT (
          CASE (SELECT category FROM cost)
            WHEN 'sunday_special' THEN (SELECT mode_name FROM cost) ILIKE '%battle royale%' AND (SELECT team_size FROM cost) = 1
            WHEN 'premium' THEN (SELECT tier_key FROM my_tier) != 'normal'
            WHEN 'challenger' THEN
              ((SELECT mode_name FROM cost) ILIKE '%clash squad%' OR (SELECT mode_name FROM cost) ILIKE '%lone wolf%')
              AND (SELECT tier_key FROM my_tier) IN ('pro', 'elite')
            WHEN 'elite' THEN (SELECT tier_key FROM my_tier) = 'elite'
            WHEN 'creator' THEN (SELECT is_approved_creator FROM my_creator_status)
            ELSE TRUE
          END
        ) AS ok
      ),
      coupon AS (
        SELECT id, value FROM pass_coupons
        WHERE {{params.couponId}}::int IS NOT NULL
          AND id = {{params.couponId}}::int
          AND player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND status = 'available'
          AND expires_at > NOW()
          AND (SELECT arena_pass_eligible FROM cost) = TRUE
      ),
      active_sub AS (
        SELECT s.id AS subscription_id, p.discounted_entries_per_month
        FROM arena_pass_subscriptions s
        JOIN arena_pass_plans p ON p.id = s.plan_id
        WHERE s.player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND s.status = 'active'
          AND s.current_period_end > NOW()
        ORDER BY s.created_at DESC
        LIMIT 1
      ),
      discounted_entries_used AS (
        SELECT COUNT(*) AS cnt FROM arena_pass_discounted_entries e
        WHERE e.subscription_id = (SELECT subscription_id FROM active_sub)
          AND date_trunc('month', e.used_at) = date_trunc('month', NOW())
      ),
      discount_cap_ok AS (
        SELECT (
          {{params.couponId}}::int IS NULL
          OR (
            EXISTS (SELECT 1 FROM active_sub)
            AND (SELECT cnt FROM discounted_entries_used) < (SELECT discounted_entries_per_month FROM active_sub)
          )
        ) AS ok
      ),
      total AS (
        SELECT GREATEST(
          (SELECT COUNT(*) FROM slots) * (SELECT entry_fee FROM cost) - COALESCE((SELECT value FROM coupon), 0),
          0
        ) AS total_amount
      ),
      balance AS (
        SELECT
          COALESCE(SUM(CASE WHEN status = 'approved' AND type IN ('deposit', 'prize', 'refund', 'transfer_in') THEN amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN status IN ('approved', 'pending') AND type IN ('withdrawal', 'entry_fee', 'transfer_out') THEN amount ELSE 0 END), 0) AS wallet_balance
        FROM wallet_transactions
        WHERE player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
      ),
      valid_locks AS (
        SELECT COUNT(*) AS cnt FROM slot_locks
        WHERE tournament_id = {{params.tournamentId}}::int
          AND locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND expires_at > NOW()
          AND slot_number = ANY({{params.slotNumbers}}::int[])
      ),
      already_taken AS (
        SELECT COUNT(*) AS cnt FROM registrations
        WHERE tournament_id = {{params.tournamentId}}::int
          AND slot_number = ANY({{params.slotNumbers}}::int[])
      ),
      coupon_ok AS (
        SELECT (
          {{params.couponId}}::int IS NULL
          OR (EXISTS (SELECT 1 FROM coupon) AND (SELECT ok FROM discount_cap_ok))
        ) AS ok
      ),
      can_book AS (
        SELECT (
          (SELECT cnt FROM valid_locks) = (SELECT COUNT(*) FROM slots)
          AND (SELECT cnt FROM already_taken) = 0
          AND (SELECT wallet_balance FROM balance) >= (SELECT total_amount FROM total)
          AND (SELECT ok FROM coupon_ok)
          AND (SELECT ok FROM category_ok)
          AND EXISTS (SELECT 1 FROM player_profiles WHERE id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}) AND user_email = {{ user.email }} AND status = 'active')
        ) AS ok
      ),
      spend AS (
        INSERT INTO wallet_transactions (player_id, type, amount, status, reference_note, tournament_id)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'entry_fee', total.total_amount, 'approved', 'Tournament slot booking', {{params.tournamentId}}::int
        FROM total, can_book
        WHERE can_book.ok AND total.total_amount > 0
        RETURNING id
      ),
      inserted AS (
        INSERT INTO registrations (tournament_id, player_id, slot_number, team_index, team_slot, in_game_name, booked_by_player_id, amount_paid)
        SELECT
          {{params.tournamentId}}::int,
          slots.player_id,
          slots.slot_number,
          slots.team_index,
          slots.team_slot,
          slots.in_game_name,
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          (SELECT entry_fee FROM cost)
        FROM slots, can_book
        WHERE can_book.ok
        RETURNING id, tournament_id
      ),
      coupon_used AS (
        UPDATE pass_coupons SET status = 'used', used_at = NOW(), used_tournament_id = {{params.tournamentId}}::int
        WHERE id = (SELECT id FROM coupon)
          AND EXISTS (SELECT 1 FROM can_book WHERE ok)
        RETURNING id
      ),
      redemption AS (
        INSERT INTO coupon_redemptions (coupon_id, player_id, tournament_id, discount_amount)
        SELECT coupon.id, (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), {{params.tournamentId}}::int, coupon.value
        FROM coupon, can_book
        WHERE can_book.ok
        RETURNING id
      ),
      discounted_entry_used AS (
        INSERT INTO arena_pass_discounted_entries (player_id, subscription_id, tournament_id, registration_id)
        SELECT
          (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}),
          active_sub.subscription_id,
          {{params.tournamentId}}::int,
          (SELECT id FROM inserted LIMIT 1)
        FROM active_sub, coupon, can_book
        WHERE can_book.ok
        RETURNING id
      ),
      released AS (
        DELETE FROM slot_locks
        WHERE tournament_id = {{params.tournamentId}}::int
          AND locked_by_player_id = (SELECT id FROM player_profiles WHERE user_email = {{ user.email }})
          AND slot_number = ANY({{params.slotNumbers}}::int[])
          AND EXISTS (SELECT 1 FROM can_book WHERE ok)
        RETURNING id
      ),
      notified AS (
        INSERT INTO notifications (player_id, title, message, type)
        SELECT (SELECT id FROM player_profiles WHERE user_email = {{ user.email }}), 'Slot booked', 'You booked ' || (SELECT COUNT(*) FROM slots) || ' slot(s) for ' || t.title || '.', 'success'
        FROM inserted
        JOIN tournaments t ON t.id = inserted.tournament_id
        LIMIT 1
        RETURNING id
      )
      SELECT (SELECT ok FROM can_book) AS success, (SELECT COUNT(*) FROM inserted) AS slots_booked, (SELECT total_amount FROM total) AS total_amount;
    `,
  });
}

export default confirmPaidSlotBooking;
