-- ===== 1787300000_init_arena_league_platform.sql =====
-- ===== 1786550000_init_arena_league_platform ====
-- Arena League Esports Tournament Platform: full initial schema.
-- Games, custom per-game modes, players, tournaments, brackets, wallet, daily quests, coins,
-- notifications, content blocks, support chat, community feed, polls, and giveaways.

-- Games catalog
CREATE TABLE games (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon_url TEXT,
  banner_url TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Game modes: fully custom per game (name, icon/image, team size). Not shared across games.
CREATE TABLE game_modes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id BIGINT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon_url TEXT,
  team_size INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_game_modes_game_id ON game_modes (game_id);

-- Player profiles (linked to UI Bakery workspace user by email)
CREATE TABLE player_profiles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_email TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  favorite_game_id BIGINT REFERENCES games (id) ON DELETE SET NULL,
  bio TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  total_wins INT NOT NULL DEFAULT 0,
  total_matches INT NOT NULL DEFAULT 0,
  points INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_player_profiles_favorite_game ON player_profiles (favorite_game_id);

-- Tournaments (linked to a game and one of that game's custom modes)
CREATE TABLE tournaments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id BIGINT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  mode_id BIGINT REFERENCES game_modes (id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'upcoming',
  entry_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  prize_pool NUMERIC(12, 2) NOT NULL DEFAULT 0,
  max_participants INT NOT NULL DEFAULT 0,
  rules TEXT,
  banner_url TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_sunday_special BOOLEAN NOT NULL DEFAULT FALSE,
  entry_coins INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tournaments_game_id ON tournaments (game_id);
CREATE INDEX idx_tournaments_mode_id ON tournaments (mode_id);
CREATE INDEX idx_tournaments_status ON tournaments (status);

-- Tournament registrations
CREATE TABLE registrations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id BIGINT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  team_name TEXT,
  status TEXT NOT NULL DEFAULT 'registered',
  seed INT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_id, player_id)
);

CREATE INDEX idx_registrations_tournament_id ON registrations (tournament_id);
CREATE INDEX idx_registrations_player_id ON registrations (player_id);

-- Bracket matches
CREATE TABLE matches (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id BIGINT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  round_number INT NOT NULL DEFAULT 1,
  match_number INT NOT NULL DEFAULT 1,
  player_a_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  player_b_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  player_a_score INT,
  player_b_score INT,
  winner_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_matches_tournament_id ON matches (tournament_id);

-- Ranked match results for battle-royale style matches (e.g. Free Fire, BGMI).
-- Admin uploads a ranked list of players per match; only top-3 finishers count
-- toward the daily quest "win" task.
CREATE TABLE match_results (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id BIGINT NOT NULL REFERENCES matches (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  rank_position INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, player_id)
);

CREATE INDEX idx_match_results_match_id ON match_results (match_id);
CREATE INDEX idx_match_results_player_id ON match_results (player_id);
CREATE INDEX idx_match_results_rank ON match_results (rank_position);

-- Wallet transactions (manual ledger) - includes deposit/withdrawal payout details
CREATE TABLE wallet_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reference_note TEXT,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  reviewed_by TEXT,
  upi_id TEXT,
  payout_method TEXT,
  gmail TEXT,
  redeem_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wallet_transactions_player_id ON wallet_transactions (player_id);
CREATE INDEX idx_wallet_transactions_status ON wallet_transactions (status);
CREATE INDEX idx_wallet_transactions_created_at ON wallet_transactions (created_at);

-- Daily quest progress per player, per calendar day
CREATE TABLE daily_quests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  quest_date DATE NOT NULL DEFAULT CURRENT_DATE,
  checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  checkin_streak INT NOT NULL DEFAULT 0,
  join_count INT NOT NULL DEFAULT 0,
  win_count INT NOT NULL DEFAULT 0,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, quest_date)
);

CREATE INDEX idx_daily_quests_player_id ON daily_quests (player_id);

-- Coin ledger: separate currency earned via quests, spendable on Sunday Special entries
CREATE TABLE coin_transactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount INT NOT NULL,
  reference_note TEXT,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coin_transactions_player_id ON coin_transactions (player_id);

-- Notifications
CREATE TABLE notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_player_id ON notifications (player_id);

-- Site content settings (banners, branding) - key/value content blocks
CREATE TABLE content_blocks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  block_key TEXT NOT NULL UNIQUE,
  title TEXT,
  subtitle TEXT,
  image_url TEXT,
  link_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Support chat: FAQ menu, conversations, and messages between players and support agents.

CREATE TABLE support_faq_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One support conversation per player (FAQ bot session, optionally escalated to a human agent)
CREATE TABLE support_conversations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'bot',
  assigned_admin_email TEXT,
  player_unread_count INT NOT NULL DEFAULT 0,
  admin_unread_count INT NOT NULL DEFAULT 0,
  last_message_preview TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id)
);

CREATE INDEX idx_support_conversations_status ON support_conversations (status);
CREATE INDEX idx_support_conversations_resolved_at ON support_conversations (resolved_at);

-- Individual chat messages within a conversation
CREATE TABLE support_messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES support_conversations (id) ON DELETE CASCADE,
  sender_type TEXT NOT NULL,
  sender_label TEXT,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_support_messages_conversation_id ON support_messages (conversation_id);

-- Polls: admin-published questions with multiple choice options
CREATE TABLE polls (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_polls_status ON polls (status);

CREATE TABLE poll_options (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  poll_id BIGINT NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_poll_options_poll_id ON poll_options (poll_id);

CREATE TABLE poll_votes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  poll_id BIGINT NOT NULL REFERENCES polls (id) ON DELETE CASCADE,
  option_id BIGINT NOT NULL REFERENCES poll_options (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (poll_id, player_id)
);

CREATE INDEX idx_poll_votes_poll_id ON poll_votes (poll_id);
CREATE INDEX idx_poll_votes_option_id ON poll_votes (option_id);

-- Community feed: admin-only posts visible to all players (optionally attaches a poll)
CREATE TABLE community_posts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  author_email TEXT NOT NULL,
  author_name TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  image_url TEXT,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  poll_id BIGINT REFERENCES polls (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_community_posts_created_at ON community_posts (created_at);
CREATE INDEX idx_community_posts_poll_id ON community_posts (poll_id);

-- Giveaways: admin-published prizes with entries and a selected winner
CREATE TABLE giveaways (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  prize TEXT NOT NULL,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  ends_at TIMESTAMPTZ NOT NULL,
  winner_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  announced_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_giveaways_status ON giveaways (status);
CREATE INDEX idx_giveaways_ends_at ON giveaways (ends_at);

CREATE TABLE giveaway_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  giveaway_id BIGINT NOT NULL REFERENCES giveaways (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (giveaway_id, player_id)
);

CREATE INDEX idx_giveaway_entries_giveaway_id ON giveaway_entries (giveaway_id);

-- Seed data: games
INSERT INTO games (name, slug, icon_url, banner_url, description, sort_order) VALUES
('Free Fire', 'free-fire', '/assets/images/default.svg', '/assets/images/default.svg', 'Battle royale action on mobile.', 1),
('BGMI', 'bgmi', '/assets/images/default.svg', '/assets/images/default.svg', 'Battlegrounds Mobile India.', 2),
('PUBG', 'pubg', '/assets/images/default.svg', '/assets/images/default.svg', 'PlayerUnknown''s Battlegrounds.', 3),
('Valorant', 'valorant', '/assets/images/default.svg', '/assets/images/default.svg', 'Tactical 5v5 shooter.', 4);

-- Seed data: custom modes per game (matching Battle Royale / 1v1 / 2v2 / 4v4 / Free Match style options)
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Battle Royale', '/assets/images/default.svg', 1, 1 FROM games WHERE slug = 'free-fire';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'CS/LW 1V1', '/assets/images/default.svg', 1, 2 FROM games WHERE slug = 'free-fire';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Only Head 2V2', '/assets/images/default.svg', 2, 3 FROM games WHERE slug = 'free-fire';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'CS 4V4', '/assets/images/default.svg', 4, 4 FROM games WHERE slug = 'free-fire';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Free Match', '/assets/images/default.svg', 1, 5 FROM games WHERE slug = 'free-fire';

INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Solo', '/assets/images/default.svg', 1, 1 FROM games WHERE slug = 'bgmi';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Duo', '/assets/images/default.svg', 2, 2 FROM games WHERE slug = 'bgmi';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Squad', '/assets/images/default.svg', 4, 3 FROM games WHERE slug = 'bgmi';

INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Duo', '/assets/images/default.svg', 2, 1 FROM games WHERE slug = 'pubg';
INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Squad', '/assets/images/default.svg', 4, 2 FROM games WHERE slug = 'pubg';

INSERT INTO game_modes (game_id, name, icon_url, team_size, sort_order)
SELECT id, 'Custom Room 5V5', '/assets/images/default.svg', 5, 1 FROM games WHERE slug = 'valorant';

-- Seed data: content blocks
INSERT INTO content_blocks (block_key, title, subtitle, image_url, sort_order) VALUES
('hero_banner', 'Compete. Win. Rise to the Top.', 'Join the biggest esports tournaments and claim your prize.', '/assets/images/default.svg', 1),
('site_branding', 'Arena League', 'Esports Tournament Platform', '/assets/images/default.svg', 0);

-- Seed data: sample tournaments (linked to game + custom mode)
INSERT INTO tournaments (game_id, mode_id, title, status, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured)
SELECT g.id, gm.id, 'Free Fire Solo Showdown', 'live', 20, 2000, 64, 'Standard solo battle royale rules. No teaming.', '/assets/images/default.svg', NOW() - INTERVAL '1 hour', NOW() + INTERVAL '2 hour', TRUE
FROM games g JOIN game_modes gm ON gm.game_id = g.id AND gm.name = 'Battle Royale' WHERE g.slug = 'free-fire';

INSERT INTO tournaments (game_id, mode_id, title, status, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured)
SELECT g.id, gm.id, 'BGMI Squad Clash', 'upcoming', 50, 5000, 25, 'Squad of 4. Bring your own room ID.', '/assets/images/default.svg', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 3 hour', TRUE
FROM games g JOIN game_modes gm ON gm.game_id = g.id AND gm.name = 'Squad' WHERE g.slug = 'bgmi';

INSERT INTO tournaments (game_id, mode_id, title, status, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured)
SELECT g.id, gm.id, 'PUBG Duo Sprint', 'upcoming', 15, 1200, 32, 'Duo teams only. Custom room provided.', '/assets/images/default.svg', NOW() + INTERVAL '3 day', NOW() + INTERVAL '3 day 2 hour', FALSE
FROM games g JOIN game_modes gm ON gm.game_id = g.id AND gm.name = 'Duo' WHERE g.slug = 'pubg';

INSERT INTO tournaments (game_id, mode_id, title, status, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured)
SELECT g.id, gm.id, 'Valorant Custom Room Cup', 'completed', 0, 800, 16, 'Single elimination bracket.', '/assets/images/default.svg', NOW() - INTERVAL '5 day', NOW() - INTERVAL '4 day', FALSE
FROM games g JOIN game_modes gm ON gm.game_id = g.id AND gm.name = 'Custom Room 5V5' WHERE g.slug = 'valorant';

INSERT INTO tournaments (game_id, mode_id, title, status, entry_fee, prize_pool, max_participants, rules, banner_url, start_time, end_time, is_featured, is_sunday_special, entry_coins)
SELECT g.id, gm.id, 'Sunday Special Showdown', 'upcoming', 0, 10000, 100, 'Entry via Daily Quest coins only. Standard battle royale rules.', '/assets/images/default.svg', DATE_TRUNC('week', NOW()) + INTERVAL '6 day 12 hour', DATE_TRUNC('week', NOW()) + INTERVAL '6 day 15 hour', TRUE, TRUE, 100
FROM games g JOIN game_modes gm ON gm.game_id = g.id AND gm.name = 'Battle Royale' WHERE g.slug = 'free-fire';

-- Seed data: default FAQ menu matching the player-facing quick-reply options
INSERT INTO support_faq_items (question, answer, sort_order) VALUES
('Check application progress', 'You can check your tournament registration status anytime from the Tournaments tab under "My Registrations". Approvals are usually processed within a few hours.', 1),
('Is a valid ID mandatory?', 'Yes, a valid government-issued ID is mandatory to verify your identity before prize payouts can be released.', 2),
('How long does review take?', 'Wallet deposit and withdrawal requests are typically reviewed within 24 hours by our support team.', 3),
('How do I add funds to my wallet?', 'Go to the Wallet tab and tap "Add Funds". Follow the on-screen instructions to submit a deposit request for review.', 4),
('How do I withdraw my winnings?', 'Go to the Wallet tab and tap "Withdraw". Choose UPI or Google Play redeem code as your payout method and submit the request.', 5);

-- Seed data: sample community post so the feed isn't empty
INSERT INTO community_posts (author_email, author_name, title, body, is_pinned) VALUES
('admin@arenaleague.gg', 'Arena League Team', 'Welcome to Arena League Community!', 'This is the place for announcements, updates, and everything happening across our tournaments. Stay tuned!', TRUE);

-- ===== 1786650000_add_upi_payment_settings ====
-- Adds admin-managed UPI collection IDs with rotation support for automated deposit crediting,
-- plus a client-side idempotency key on wallet_transactions to prevent duplicate deposit submissions.

CREATE TABLE upi_payment_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  upi_id TEXT NOT NULL,
  label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  usage_count INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_upi_payment_settings_active ON upi_payment_settings (is_active);

-- Idempotency key supplied by the client per deposit submission attempt, so retries/double taps
-- cannot credit the same payment twice.
ALTER TABLE wallet_transactions ADD COLUMN client_ref TEXT;
CREATE UNIQUE INDEX idx_wallet_transactions_client_ref ON wallet_transactions (client_ref) WHERE client_ref IS NOT NULL;

-- Seed two starter UPI IDs so rotation has something to rotate across out of the box.
INSERT INTO upi_payment_settings (upi_id, label, sort_order) VALUES
('arenaleague1@upi', 'Primary Collection Account', 1),
('arenaleague2@upi', 'Secondary Collection Account', 2);

-- ===== 1786750000_add_kill_milestones ====
-- Performance & Kill Milestones: track eliminations (kills) per match result so
-- kill totals can be rolled up per player, per day, to power Daily Quest
-- kill-based milestone tasks (First Blood / Sharpshooter / Dominator).

ALTER TABLE match_results ADD COLUMN kills INT NOT NULL DEFAULT 0;

-- ===== 1786850000_add_match_prize_tracking ====
-- Auto-Credit Match Winnings: link wallet "prize" transactions to the specific
-- match that generated them, so re-uploading/correcting results can safely
-- remove and replace only that match's prize credits (no double payouts).

ALTER TABLE wallet_transactions ADD COLUMN match_id BIGINT REFERENCES matches (id) ON DELETE SET NULL;

CREATE INDEX idx_wallet_transactions_match_id ON wallet_transactions (match_id);

-- ===== 1786950000_add_slot_booking ====
-- Slot Booking: adds seat/position-based tournament registration with temporary
-- locks so payment can be collected before a slot is permanently assigned.

-- Which exact slot/team/position a registration occupies, who booked+paid for it,
-- and how much was paid for that specific slot (supports a solo player paying for
-- extra friend slots, or a team leader paying for a whole Duo/Squad row).
ALTER TABLE registrations ADD COLUMN slot_number INT;
ALTER TABLE registrations ADD COLUMN team_index INT;
ALTER TABLE registrations ADD COLUMN team_slot TEXT;
ALTER TABLE registrations ADD COLUMN in_game_name TEXT;
ALTER TABLE registrations ADD COLUMN booked_by_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL;
ALTER TABLE registrations ADD COLUMN amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX idx_registrations_tournament_slot ON registrations (tournament_id, slot_number) WHERE slot_number IS NOT NULL;
CREATE INDEX idx_registrations_booked_by ON registrations (booked_by_player_id);

-- Temporary holds on a slot while a player is completing payment/confirmation.
-- Locks auto-expire (checked against expires_at) so abandoned flows free the slot.
CREATE TABLE slot_locks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id BIGINT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  slot_number INT NOT NULL,
  locked_by_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tournament_id, slot_number)
);

CREATE INDEX idx_slot_locks_expires_at ON slot_locks (expires_at);
CREATE INDEX idx_slot_locks_locked_by ON slot_locks (locked_by_player_id);

-- ===== 1786951000_fix_registrations_unique_constraint ====
-- The original (tournament_id, player_id) unique constraint incorrectly
-- prevented a Solo player from booking multiple slots (e.g. for himself and
-- friends) in the same tournament. Slot-level uniqueness is already enforced
-- by idx_registrations_tournament_slot on (tournament_id, slot_number), so
-- this player-level constraint is redundant and overly restrictive. Drop it.
ALTER TABLE registrations DROP CONSTRAINT IF EXISTS registrations_tournament_id_player_id_key;

-- ===== 1786960000_add_payment_gateway_settings ====
-- Payment Gateway settings: lets admins store gateway credentials (name, API
-- key/secret, test/live mode) ready for a future checkout integration,
-- alongside the existing UPI collection settings. Not wired into the deposit
-- flow yet - the current UPI QR flow keeps working as-is.

CREATE TABLE payment_gateway_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway_name TEXT NOT NULL,
  api_key TEXT NOT NULL,
  api_secret TEXT,
  mode TEXT NOT NULL DEFAULT 'test',
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payment_gateway_settings_active ON payment_gateway_settings (is_active);

-- ===== 1786970000_add_reserved_slot_player ====
-- Adds a dedicated system placeholder player used to represent admin-reserved
-- slots in free/Sunday Special tournaments. Reserved slots are stored as a
-- normal registration row pointing to this player, so they render/behave
-- exactly like any other booked slot everywhere in the app.
INSERT INTO player_profiles (user_email, username, status)
VALUES ('system-reserved@arenaleague.internal', 'Reserved', 'active')
ON CONFLICT (user_email) DO NOTHING;

-- ===== 1786980000_add_tournament_schedules ====
-- Recurring daily tournament schedules: instead of admins manually creating
-- the same free/Sunday Special tournament every day, they define a schedule
-- once (game, format, time of day, slot count) and a generation run creates
-- today's tournament from it if one hasn't been generated yet for that date.
-- On Sundays, schedules marked is_sunday_special_on_sunday auto-generate as a
-- Sunday Special tournament (coin-gated) instead of a plain free tournament.
CREATE TABLE tournament_schedules (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id BIGINT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  mode_id BIGINT REFERENCES game_modes (id) ON DELETE SET NULL,
  title_template TEXT NOT NULL,
  daily_time TIME NOT NULL,
  max_participants INT NOT NULL DEFAULT 0,
  prize_pool NUMERIC(12, 2) NOT NULL DEFAULT 0,
  rules TEXT,
  banner_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sunday_special_on_sunday BOOLEAN NOT NULL DEFAULT TRUE,
  entry_coins INT NOT NULL DEFAULT 0,
  sunday_entry_coins INT NOT NULL DEFAULT 0,
  reserve_all_slots BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tournament_schedules_game_id ON tournament_schedules (game_id);
CREATE INDEX idx_tournament_schedules_active ON tournament_schedules (is_active);

-- Tracks which schedule already produced a tournament for a given calendar
-- date, so re-running the generator (e.g. an hourly automation trigger) never
-- creates duplicate tournaments for the same day.
CREATE TABLE tournament_schedule_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schedule_id BIGINT NOT NULL REFERENCES tournament_schedules (id) ON DELETE CASCADE,
  run_date DATE NOT NULL,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (schedule_id, run_date)
);

-- ===== 1786990000_add_payment_gateway_rotation ====
-- Payment Gateway rotation: lets admins choose whether active gateway keys
-- rotate automatically (least-recently-used balancing, mirroring the existing
-- UPI rotation) or whether a single "Primary" key is always used while
-- rotation is switched off. Tracks usage_count/last_used_at per key so
-- rotation fairness is visible, same pattern as upi_payment_settings.

ALTER TABLE payment_gateway_settings ADD COLUMN is_primary BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE payment_gateway_settings ADD COLUMN usage_count INT NOT NULL DEFAULT 0;
ALTER TABLE payment_gateway_settings ADD COLUMN last_used_at TIMESTAMPTZ;

-- Only one active gateway key can be marked Primary at a time.
CREATE UNIQUE INDEX idx_payment_gateway_settings_primary ON payment_gateway_settings (is_primary) WHERE is_primary = TRUE;

-- Singleton settings row holding the global rotation switch for gateway keys.
CREATE TABLE payment_gateway_rotation_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rotate_usage BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO payment_gateway_rotation_settings (rotate_usage) VALUES (FALSE);

-- Track which gateway key was used to service a deposit, mirroring how
-- upi_id is tracked on wallet_transactions today.
ALTER TABLE wallet_transactions ADD COLUMN payment_gateway_id BIGINT REFERENCES payment_gateway_settings (id) ON DELETE SET NULL;

-- ===== 1786991000_add_deposit_mode_and_upi_rotation ====
-- Adds a master deposit mode switch (Manual UPI Approval vs Payment Gateway),
-- UPI ID rotation on/off control (mirroring payment_gateway_rotation_settings),
-- and a "Primary" designation for UPI IDs (mirroring payment_gateway_settings.is_primary).
-- Also tracks how a deposit was submitted (manual UPI vs automated gateway) and
-- the UPI ID the player says they paid from, so history/approval queues can
-- distinguish manual submissions from automated gateway payments.

-- Singleton settings row holding the global deposit mode switch.
-- deposit_mode = 'manual_upi' -> players use the manual UPI approval flow.
-- deposit_mode = 'gateway' -> players use the existing automated payment gateway flow.
CREATE TABLE deposit_mode_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deposit_mode TEXT NOT NULL DEFAULT 'gateway',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO deposit_mode_settings (deposit_mode) VALUES ('gateway');

-- UPI rotation on/off, same pattern as payment_gateway_rotation_settings.
CREATE TABLE upi_rotation_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rotate_usage BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO upi_rotation_settings (rotate_usage) VALUES (TRUE);

-- Primary UPI ID designation, used when rotation is switched off.
ALTER TABLE upi_payment_settings ADD COLUMN is_primary BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX idx_upi_payment_settings_primary ON upi_payment_settings (is_primary) WHERE is_primary = TRUE;

-- Distinguishes a manual UPI submission (pending admin review) from an
-- automated gateway payment (instant credit), and records the UPI ID the
-- player says they paid from for manual submissions.
ALTER TABLE wallet_transactions ADD COLUMN deposit_method TEXT;
ALTER TABLE wallet_transactions ADD COLUMN payer_upi_id TEXT;

-- ===== 1786992000_add_shop_coupons_and_store ====
-- Shop feature: digital coupons (brand gift-card style) and a full ecommerce store,
-- reusing the existing wallet_transactions / coin_transactions ledgers and the
-- existing UPI/payment-gateway deposit infrastructure for checkout.

-- ===================== Digital Coupons =====================

-- Admin-managed brands (Amazon, Flipkart, Google Play, Zomato, etc.)
CREATE TABLE coupon_brands (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  coins_per_ten_rupees INT NOT NULL DEFAULT 999,
  min_amount NUMERIC(12, 2) NOT NULL DEFAULT 10,
  max_amount NUMERIC(12, 2) NOT NULL DEFAULT 5000,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coupon_brands_active ON coupon_brands (is_active);

-- Player coupon purchases/orders
CREATE TABLE coupon_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  brand_id BIGINT NOT NULL REFERENCES coupon_brands (id) ON DELETE RESTRICT,
  face_amount NUMERIC(12, 2) NOT NULL,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  amount_charged NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'gateway',
  coins_spent INT NOT NULL DEFAULT 0,
  cash_spent NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivery_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  redeem_code TEXT,
  client_ref TEXT,
  wallet_transaction_id BIGINT REFERENCES wallet_transactions (id) ON DELETE SET NULL,
  fulfilled_by TEXT,
  fulfilled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coupon_orders_player_id ON coupon_orders (player_id);
CREATE INDEX idx_coupon_orders_brand_id ON coupon_orders (brand_id);
CREATE INDEX idx_coupon_orders_status ON coupon_orders (status);
CREATE UNIQUE INDEX idx_coupon_orders_client_ref ON coupon_orders (client_ref) WHERE client_ref IS NOT NULL;

-- ===================== Ecommerce Store =====================

-- Storefront categories (Fashion, Accessories, Electronics, ...admin-managed)
CREATE TABLE store_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_categories_active ON store_categories (is_active);

-- Products
CREATE TABLE store_products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id BIGINT REFERENCES store_categories (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  gallery_urls TEXT,
  price NUMERIC(12, 2) NOT NULL,
  original_price NUMERIC(12, 2),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.5,
  stock_quantity INT NOT NULL DEFAULT 0,
  out_of_stock BOOLEAN NOT NULL DEFAULT FALSE,
  is_best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_products_category_id ON store_products (category_id);
CREATE INDEX idx_store_products_active ON store_products (is_active);
CREATE INDEX idx_store_products_best_seller ON store_products (is_best_seller);
CREATE INDEX idx_store_products_new_arrival ON store_products (is_new_arrival);

-- Player shipping addresses
CREATE TABLE store_addresses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_addresses_player_id ON store_addresses (player_id);

-- Store orders (one per checkout)
CREATE TABLE store_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  address_id BIGINT REFERENCES store_addresses (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  payment_method TEXT NOT NULL DEFAULT 'gateway',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  client_ref TEXT,
  wallet_transaction_id BIGINT REFERENCES wallet_transactions (id) ON DELETE SET NULL,
  shipping_full_name TEXT,
  shipping_phone TEXT,
  shipping_line1 TEXT,
  shipping_line2 TEXT,
  shipping_city TEXT,
  shipping_state TEXT,
  shipping_pincode TEXT,
  tracking_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_orders_player_id ON store_orders (player_id);
CREATE INDEX idx_store_orders_status ON store_orders (status);
CREATE UNIQUE INDEX idx_store_orders_client_ref ON store_orders (client_ref) WHERE client_ref IS NOT NULL;

-- Line items per store order
CREATE TABLE store_order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES store_products (id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_image_url TEXT,
  unit_price NUMERIC(12, 2) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  line_total NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_order_items_order_id ON store_order_items (order_id);
CREATE INDEX idx_store_order_items_product_id ON store_order_items (product_id);

-- ===================== Seed data =====================

INSERT INTO coupon_brands (name, logo_url, discount_percent, coins_per_ten_rupees, min_amount, max_amount, sort_order) VALUES
('Amazon', '/assets/images/default.svg', 10, 999, 10, 5000, 1),
('Flipkart', '/assets/images/default.svg', 8, 899, 10, 5000, 2),
('Google Play', '/assets/images/default.svg', 5, 799, 10, 2000, 3),
('Zomato', '/assets/images/default.svg', 12, 999, 10, 1000, 4);

INSERT INTO store_categories (name, slug, image_url, sort_order) VALUES
('Fashion', 'fashion', '/assets/images/default.svg', 1),
('Accessories', 'accessories', '/assets/images/default.svg', 2),
('Electronics', 'electronics', '/assets/images/default.svg', 3),
('Home & Living', 'home-living', '/assets/images/default.svg', 4);

INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Classic Denim Jacket', 'A timeless denim jacket that pairs with everything in your wardrobe.', '/assets/images/default.svg', 1499, 1999, 25, 4.5, 40, TRUE, FALSE, 1 FROM store_categories WHERE slug = 'fashion';
INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Graphic Print T-Shirt', 'Soft cotton tee with bold graphic print.', '/assets/images/default.svg', 499, 699, 28, 4.2, 100, FALSE, TRUE, 2 FROM store_categories WHERE slug = 'fashion';
INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Leather Wrist Watch', 'Elegant leather strap analog watch.', '/assets/images/default.svg', 1299, 1799, 27, 4.6, 25, TRUE, FALSE, 1 FROM store_categories WHERE slug = 'accessories';
INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Polarized Sunglasses', 'UV-protected polarized sunglasses.', '/assets/images/default.svg', 599, 899, 33, 4.3, 60, FALSE, TRUE, 2 FROM store_categories WHERE slug = 'accessories';
INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Wireless Earbuds', 'True wireless earbuds with noise cancellation.', '/assets/images/default.svg', 1999, 2999, 33, 4.4, 50, TRUE, FALSE, 1 FROM store_categories WHERE slug = 'electronics';
INSERT INTO store_products (category_id, name, description, image_url, price, original_price, discount_percent, rating, stock_quantity, is_best_seller, is_new_arrival, sort_order)
SELECT id, 'Fast Charging Power Bank', '20000mAh power bank with fast charging.', '/assets/images/default.svg', 1299, 1599, 19, 4.1, 0, FALSE, TRUE, 2 FROM store_categories WHERE slug = 'electronics';

UPDATE store_products SET out_of_stock = TRUE WHERE stock_quantity = 0;

-- ===== 1786993000_add_variants_wishlist_order_detail ====
-- Product variants (e.g. Size, Color), shopper wishlist, and richer order-item
-- snapshots so the admin order detail view can show exactly what was bought.

-- ===================== Product Variants =====================

CREATE TABLE store_product_variants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES store_products (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  options TEXT,
  price NUMERIC(12, 2) NOT NULL,
  stock_quantity INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_store_product_variants_product_id ON store_product_variants (product_id);
CREATE INDEX idx_store_product_variants_active ON store_product_variants (is_active);

-- ===================== Wishlist =====================

CREATE TABLE player_wishlists (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES store_products (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_player_wishlists_player_product ON player_wishlists (player_id, product_id);
CREATE INDEX idx_player_wishlists_player_id ON player_wishlists (player_id);

-- ===================== Order item variant snapshot =====================

ALTER TABLE store_order_items
  ADD COLUMN variant_id BIGINT REFERENCES store_product_variants (id) ON DELETE SET NULL,
  ADD COLUMN variant_name TEXT,
  ADD COLUMN variant_options TEXT;

CREATE INDEX idx_store_order_items_variant_id ON store_order_items (variant_id);

-- ===== 1787000000_add_arena_pass_membership ====
-- Arena Pass premium membership: plans, subscriptions, promotional coupon
-- wallet, redemptions, and per-tournament eligibility for member discounts.

-- ===================== Plans =====================

CREATE TABLE arena_pass_plans (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  billing_period TEXT NOT NULL DEFAULT 'monthly',
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 10,
  discount_cap NUMERIC(12, 2) NOT NULL DEFAULT 20,
  monthly_coupon_count INT NOT NULL DEFAULT 3,
  monthly_coupon_value NUMERIC(12, 2) NOT NULL DEFAULT 10,
  early_access_minutes INT NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ===================== Subscriptions =====================

CREATE TABLE arena_pass_subscriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  plan_id BIGINT NOT NULL REFERENCES arena_pass_plans (id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'active',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  streak_months INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_arena_pass_subscriptions_player_id ON arena_pass_subscriptions (player_id);
CREATE INDEX idx_arena_pass_subscriptions_status ON arena_pass_subscriptions (status);

-- ===================== Payment orders =====================

CREATE TABLE arena_pass_payment_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  plan_id BIGINT NOT NULL REFERENCES arena_pass_plans (id) ON DELETE RESTRICT,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  payment_method TEXT,
  reference_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_arena_pass_payment_orders_player_id ON arena_pass_payment_orders (player_id);

-- ===================== Coupons =====================

CREATE TABLE pass_coupons (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  value NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  used_tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_pass_coupons_code ON pass_coupons (code);
CREATE INDEX idx_pass_coupons_player_id ON pass_coupons (player_id);
CREATE INDEX idx_pass_coupons_status ON pass_coupons (status);

-- ===================== Coupon redemptions (audit trail) =====================

CREATE TABLE coupon_redemptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id BIGINT NOT NULL REFERENCES pass_coupons (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coupon_redemptions_player_id ON coupon_redemptions (player_id);

-- ===================== Tournament eligibility for Arena Pass benefits =====================

ALTER TABLE tournaments
  ADD COLUMN arena_pass_eligible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN arena_pass_early_access BOOLEAN NOT NULL DEFAULT FALSE;

-- ===================== Seed default plan =====================

INSERT INTO arena_pass_plans (name, price, billing_period, discount_percent, discount_cap, monthly_coupon_count, monthly_coupon_value, early_access_minutes, is_active, sort_order)
VALUES ('Arena Pass', 49, 'monthly', 10, 20, 3, 10, 30, TRUE, 1);

-- ===== 1787200000_add_arena_pass_referrals_perks ====
-- Arena Pass extensions: referral program, birthday/anniversary rewards,
-- partner deals content, and configurable perk text for the membership page.

-- ===================== Player referral + birthday fields =====================

ALTER TABLE player_profiles
  ADD COLUMN referral_code TEXT,
  ADD COLUMN referred_by_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  ADD COLUMN birthday DATE;

CREATE UNIQUE INDEX idx_player_profiles_referral_code ON player_profiles (referral_code) WHERE referral_code IS NOT NULL;

-- ===================== Referral rewards (audit trail) =====================

CREATE TABLE arena_pass_referral_rewards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  referrer_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  referred_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  referrer_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  referred_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  bonus_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_arena_pass_referral_rewards_referred ON arena_pass_referral_rewards (referred_player_id);
CREATE INDEX idx_arena_pass_referral_rewards_referrer ON arena_pass_referral_rewards (referrer_player_id);

-- ===================== Birthday / anniversary reward tracking =====================

CREATE TABLE arena_pass_milestone_rewards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  milestone_type TEXT NOT NULL,
  coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  reward_year INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_arena_pass_milestone_unique ON arena_pass_milestone_rewards (player_id, milestone_type, reward_year);

-- ===================== Partner deals (member-only content) =====================

CREATE TABLE arena_pass_partner_deals (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT,
  logo_url TEXT,
  cta_label TEXT,
  cta_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO arena_pass_partner_deals (title, description, category, cta_label, sort_order) VALUES
('10% off gaming gear', 'Exclusive discount on headsets, controllers, and accessories at our partner store.', 'Accessories', 'View deal', 1),
('Free delivery on your first order', 'Get free delivery on orders above ₹199 from our food delivery partner.', 'Food Delivery', 'Order now', 2),
('20% off at partner cafés', 'Show your Arena Pass badge at checkout to get 20% off at select gaming cafés.', 'Café', 'Find cafés', 3);

-- ===================== Configurable perk text for the membership page =====================

CREATE TABLE arena_pass_perks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  icon_key TEXT NOT NULL DEFAULT 'sparkles',
  title TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO arena_pass_perks (icon_key, title, description, sort_order) VALUES
('percent', 'Tournament discounts', '10% off eligible tournament entries, capped at ₹20 per entry.', 1),
('ticket', 'Monthly coupon wallet', '3 coupons worth ₹10 each, credited every billing cycle.', 2),
('lock', 'Member-only tournaments', 'Unlock exclusive tournaments only for Arena Pass members.', 3),
('timer', 'Priority registration', 'Register up to 30 minutes before everyone else on eligible tournaments.', 4),
('crown', 'Membership leaderboard', 'Compete on a separate leaderboard just for Arena Pass members.', 5),
('badge-check', 'Member badge', 'Show off your Arena Pass badge on your profile and in tournaments.', 6),
('gift', 'Birthday & anniversary rewards', 'Get a surprise coupon around your birthday and subscription anniversary.', 7),
('users', 'Referral rewards', 'You and your friend both get bonus coupons when they join Arena Pass.', 8),
('store', 'Partner deals', 'Exclusive discounts from accessory stores, cafés, and food delivery partners.', 9);

-- ===================== Referral code backfill for existing players =====================

UPDATE player_profiles
SET referral_code = 'AP-' || UPPER(SUBSTRING(MD5(id || '-' || user_email || '-' || RANDOM()::text), 1, 7))
WHERE referral_code IS NULL;


-- ===== 1787400000_arena_pass_multi_tier.sql =====
-- Arena Pass multi-tier membership: three tiers (Pass, Pro, Elite), each
-- purchasable at four durations (monthly, 3-month, 6-month, yearly), with
-- per-tier perks, tournament eligibility, legacy grandfathering for
-- existing subscribers, and eligible-tiers targeting for partner deals.

-- ===================== Tier identity =====================

ALTER TABLE arena_pass_plans
  ADD COLUMN tier_key TEXT,
  ADD COLUMN badge_label TEXT,
  ADD COLUMN badge_style TEXT NOT NULL DEFAULT 'gradient-amber-fuchsia',
  ADD COLUMN is_most_popular BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN discounted_entries_per_month INT NOT NULL DEFAULT 10,
  ADD COLUMN has_exclusive_tournaments BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN has_leaderboard BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN has_partner_deals BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN has_priority_notifications BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN has_profile_customization BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE arena_pass_plans SET tier_key = 'pass', badge_label = 'Arena Pass' WHERE tier_key IS NULL;

ALTER TABLE arena_pass_plans ALTER COLUMN tier_key SET NOT NULL;
CREATE UNIQUE INDEX idx_arena_pass_plans_tier_key ON arena_pass_plans (tier_key);

-- ===================== Per-duration pricing =====================

CREATE TABLE arena_pass_plan_durations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plan_id BIGINT NOT NULL REFERENCES arena_pass_plans (id) ON DELETE CASCADE,
  duration_key TEXT NOT NULL,
  duration_months INT NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_arena_pass_plan_durations_unique ON arena_pass_plan_durations (plan_id, duration_key);
CREATE INDEX idx_arena_pass_plan_durations_plan_id ON arena_pass_plan_durations (plan_id);

-- ===================== Add Pro and Elite tiers =====================

INSERT INTO arena_pass_plans (
  name, price, billing_period, discount_percent, discount_cap, monthly_coupon_count, monthly_coupon_value,
  early_access_minutes, is_active, sort_order, tier_key, badge_label, badge_style, is_most_popular,
  discounted_entries_per_month, has_exclusive_tournaments, has_leaderboard, has_partner_deals,
  has_priority_notifications, has_profile_customization
) VALUES
  ('Arena Pass Pro', 99, 'monthly', 15, 30, 5, 15, 45, TRUE, 2, 'pro', 'Arena Pass Pro', 'gradient-violet-blue', TRUE,
   20, TRUE, TRUE, TRUE, TRUE, FALSE),
  ('Arena Elite', 199, 'monthly', 20, 50, 8, 20, 60, TRUE, 3, 'elite', 'Arena Elite', 'gradient-amber-rose', FALSE,
   999999, TRUE, TRUE, TRUE, TRUE, TRUE);

-- Update existing default plan's perks to match the new discounted-entry limit field.
UPDATE arena_pass_plans SET discounted_entries_per_month = 10 WHERE tier_key = 'pass';

-- ===================== Seed per-duration pricing =====================
-- Monthly and yearly are the tier's canonical prices; 3M/6M are computed on
-- an increasing-discount curve between monthly x N and yearly, then stored so
-- admins can freely override any value afterwards.

INSERT INTO arena_pass_plan_durations (plan_id, duration_key, duration_months, price, sort_order)
SELECT id, 'monthly', 1, price, 1 FROM arena_pass_plans;

INSERT INTO arena_pass_plan_durations (plan_id, duration_key, duration_months, price, sort_order)
SELECT id, 'yearly',
  CASE tier_key WHEN 'pass' THEN 449 WHEN 'pro' THEN 899 WHEN 'elite' THEN 1799 ELSE price * 12 * 0.8 END,
  12, 4
FROM arena_pass_plans;

-- 3-month: monthly x3 minus a small discount (roughly halfway toward the yearly rate).
INSERT INTO arena_pass_plan_durations (plan_id, duration_key, duration_months, price, sort_order)
SELECT
  p.id, '3_months', 3,
  ROUND(p.price * 3 - ((p.price * 3) - (y.price / 4)) * 0.35, 2),
  2
FROM arena_pass_plans p
JOIN arena_pass_plan_durations y ON y.plan_id = p.id AND y.duration_key = 'yearly';

-- 6-month: deeper discount than 3-month, still above the effective yearly rate.
INSERT INTO arena_pass_plan_durations (plan_id, duration_key, duration_months, price, sort_order)
SELECT
  p.id, '6_months', 6,
  ROUND(p.price * 6 - ((p.price * 6) - (y.price / 2)) * 0.55, 2),
  3
FROM arena_pass_plans p
JOIN arena_pass_plan_durations y ON y.plan_id = p.id AND y.duration_key = 'yearly';

-- Fix seeded monthly duration rows to use the correct explicit monthly price
-- (overrides the plan.price copy above for the two new tiers, already correct for pass).
UPDATE arena_pass_plan_durations d SET price = p.price
FROM arena_pass_plans p
WHERE d.plan_id = p.id AND d.duration_key = 'monthly';

-- ===================== Subscriptions: duration + legacy grandfathering =====================

ALTER TABLE arena_pass_subscriptions
  ADD COLUMN duration_key TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN duration_months INT NOT NULL DEFAULT 1,
  ADD COLUMN is_legacy BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN legacy_upgrade_tier_id BIGINT REFERENCES arena_pass_plans (id) ON DELETE SET NULL,
  ADD COLUMN legacy_upgrade_duration_key TEXT;

-- Grandfather all currently active subscriptions under the original terms.
UPDATE arena_pass_subscriptions SET is_legacy = TRUE WHERE status = 'active' AND current_period_end > NOW();

ALTER TABLE arena_pass_payment_orders
  ADD COLUMN duration_key TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN duration_months INT NOT NULL DEFAULT 1;

-- ===================== Coupons: track which tier issued them =====================

ALTER TABLE pass_coupons
  ADD COLUMN plan_id BIGINT REFERENCES arena_pass_plans (id) ON DELETE SET NULL,
  ADD COLUMN tier_key TEXT;

UPDATE pass_coupons c SET plan_id = s.plan_id, tier_key = p.tier_key
FROM arena_pass_subscriptions s
JOIN arena_pass_plans p ON p.id = s.plan_id
WHERE c.subscription_id = s.id AND c.plan_id IS NULL;

-- ===================== Tournament tier eligibility =====================
-- A tournament can be eligible for any subset of tiers, each with its own
-- early-access window (minutes before start_time that tier may register).

CREATE TABLE tournament_tier_eligibility (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id BIGINT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  plan_id BIGINT NOT NULL REFERENCES arena_pass_plans (id) ON DELETE CASCADE,
  early_access_minutes INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_tournament_tier_eligibility_unique ON tournament_tier_eligibility (tournament_id, plan_id);
CREATE INDEX idx_tournament_tier_eligibility_tournament_id ON tournament_tier_eligibility (tournament_id);

-- Backfill: tournaments already flagged arena_pass_eligible become eligible for all current tiers.
INSERT INTO tournament_tier_eligibility (tournament_id, plan_id, early_access_minutes)
SELECT t.id, p.id, CASE WHEN t.arena_pass_early_access THEN p.early_access_minutes ELSE 0 END
FROM tournaments t
JOIN arena_pass_plans p ON TRUE
WHERE t.arena_pass_eligible = TRUE
ON CONFLICT DO NOTHING;

-- ===================== Discounted-entry usage tracking (per member per month) =====================

CREATE TABLE arena_pass_discounted_entries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  registration_id BIGINT REFERENCES registrations (id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_arena_pass_discounted_entries_player_month ON arena_pass_discounted_entries (player_id, used_at);

-- ===================== Partner deals: eligible tiers =====================

CREATE TABLE arena_pass_partner_deal_tiers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deal_id BIGINT NOT NULL REFERENCES arena_pass_partner_deals (id) ON DELETE CASCADE,
  plan_id BIGINT NOT NULL REFERENCES arena_pass_plans (id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_arena_pass_partner_deal_tiers_unique ON arena_pass_partner_deal_tiers (deal_id, plan_id);

-- Existing deals become eligible for all current tiers by default.
INSERT INTO arena_pass_partner_deal_tiers (deal_id, plan_id)
SELECT d.id, p.id FROM arena_pass_partner_deals d JOIN arena_pass_plans p ON TRUE
ON CONFLICT DO NOTHING;

-- ===================== Perks: per-tier checklist =====================
-- Existing arena_pass_perks rows become the shared "Pass" tier perk list;
-- link them explicitly and duplicate an extended checklist for Pro/Elite.

ALTER TABLE arena_pass_perks
  ADD COLUMN plan_id BIGINT REFERENCES arena_pass_plans (id) ON DELETE CASCADE;

UPDATE arena_pass_perks SET plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'pass') WHERE plan_id IS NULL;

ALTER TABLE arena_pass_perks ALTER COLUMN plan_id SET NOT NULL;
CREATE INDEX idx_arena_pass_perks_plan_id ON arena_pass_perks (plan_id);

INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order)
SELECT (SELECT id FROM arena_pass_plans WHERE tier_key = 'pro'), icon_key, title, description, sort_order
FROM arena_pass_perks WHERE plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'pass');

INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order) VALUES
((SELECT id FROM arena_pass_plans WHERE tier_key = 'pro'), 'sparkles', 'Priority notifications', 'Get tournament and drop alerts before everyone else.', 10),
((SELECT id FROM arena_pass_plans WHERE tier_key = 'elite'), 'sparkles', 'Priority notifications', 'Get tournament and drop alerts before everyone else.', 10);

INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order)
SELECT (SELECT id FROM arena_pass_plans WHERE tier_key = 'elite'), icon_key, title, description, sort_order
FROM arena_pass_perks WHERE plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'pro') AND title <> 'Priority notifications';

INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order) VALUES
((SELECT id FROM arena_pass_plans WHERE tier_key = 'elite'), 'user-cog', 'Profile customization', 'Unlock exclusive profile themes, frames, and flair.', 11);

-- ===== 1787400100_fix_arena_pass_yearly_duration.sql =====
-- Fixes a column-order bug from the previous migration where the yearly
-- duration row was inserted with duration_months and price swapped.

UPDATE arena_pass_plan_durations
SET duration_months = 12,
    price = CASE
      WHEN plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'pass') THEN 449
      WHEN plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'pro') THEN 899
      WHEN plan_id = (SELECT id FROM arena_pass_plans WHERE tier_key = 'elite') THEN 1799
      ELSE price
    END
WHERE duration_key = 'yearly';

-- ===== 1787500000_arena_pass_tier_rebalance.sql =====
-- Arena Pass tier rebalance: updated monthly prices, coupon counts/values,
-- and discounted-entry caps for all three tiers (Pass, Pro, Elite). Elite's
-- previous "unlimited" sentinel (999999) is replaced with a real, enforced
-- monthly cap of 20. Long-term (3/6/12-month) pricing is refreshed to match
-- the new structure, and the yearly duration is flagged as "Best Value" for
-- all tiers.

-- ===================== Tier core numbers =====================

UPDATE arena_pass_plans SET
  price = 49,
  monthly_coupon_count = 3,
  monthly_coupon_value = 5,
  discounted_entries_per_month = 5
WHERE tier_key = 'pass';

UPDATE arena_pass_plans SET
  price = 99,
  monthly_coupon_count = 5,
  monthly_coupon_value = 10,
  discounted_entries_per_month = 10
WHERE tier_key = 'pro';

UPDATE arena_pass_plans SET
  price = 199,
  monthly_coupon_count = 8,
  monthly_coupon_value = 15,
  discounted_entries_per_month = 20
WHERE tier_key = 'elite';

-- ===================== Long-term duration pricing =====================

UPDATE arena_pass_plan_durations d SET price = p.price
FROM arena_pass_plans p
WHERE d.plan_id = p.id AND d.duration_key = 'monthly';

UPDATE arena_pass_plan_durations d SET price = 129
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pass' AND d.duration_key = '3_months';
UPDATE arena_pass_plan_durations d SET price = 249
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pass' AND d.duration_key = '6_months';
UPDATE arena_pass_plan_durations d SET price = 449, duration_months = 12
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pass' AND d.duration_key = 'yearly';

UPDATE arena_pass_plan_durations d SET price = 269
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pro' AND d.duration_key = '3_months';
UPDATE arena_pass_plan_durations d SET price = 499
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pro' AND d.duration_key = '6_months';
UPDATE arena_pass_plan_durations d SET price = 899, duration_months = 12
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'pro' AND d.duration_key = 'yearly';

UPDATE arena_pass_plan_durations d SET price = 549
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'elite' AND d.duration_key = '3_months';
UPDATE arena_pass_plan_durations d SET price = 999
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'elite' AND d.duration_key = '6_months';
UPDATE arena_pass_plan_durations d SET price = 1799, duration_months = 12
FROM arena_pass_plans p WHERE d.plan_id = p.id AND p.tier_key = 'elite' AND d.duration_key = 'yearly';

-- ===================== "Best Value" badge on the yearly duration =====================

ALTER TABLE arena_pass_plan_durations
  ADD COLUMN IF NOT EXISTS badge_label TEXT;

UPDATE arena_pass_plan_durations SET badge_label = 'Best Value' WHERE duration_key = 'yearly';
UPDATE arena_pass_plan_durations SET badge_label = NULL WHERE duration_key <> 'yearly';

-- ===== 1787600000_app_updates_gate.sql =====
-- App Updates gate: lets admins publish a new app version with release notes
-- and a download link, and forces every player to confirm they've updated
-- before continuing to use the app.

CREATE TABLE
  app_versions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version_label TEXT NOT NULL,
    release_notes TEXT NOT NULL,
    download_url TEXT NOT NULL,
    created_by TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE TABLE
  app_version_confirmations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version_id BIGINT NOT NULL REFERENCES app_versions (id) ON DELETE CASCADE,
    player_id BIGINT NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW (),
    UNIQUE (version_id, player_id)
  );

CREATE INDEX idx_app_version_confirmations_version_id ON app_version_confirmations (version_id);

CREATE INDEX idx_app_version_confirmations_player_id ON app_version_confirmations (player_id);

-- ===== 1787700000_partners_and_social_media.sql =====
-- Partners & Sponsorship and Social Media & Networks home page sections.

CREATE TABLE partners (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  website_url TEXT NOT NULL,
  logo_url TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_partners_active_sort ON partners (is_active, sort_order);

CREATE TABLE social_media_accounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform TEXT NOT NULL,
  description TEXT,
  profile_url TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_social_media_accounts_active_sort ON social_media_accounts (is_active, sort_order);

INSERT INTO partners (name, description, website_url, sort_order) VALUES
('GearUp Gaming', 'Official peripherals partner providing gaming gear for tournament winners.', 'https://example.com/gearup', 1),
('BoltEnergy', 'Energy drink sponsor fueling our esports athletes.', 'https://example.com/boltenergy', 2);

INSERT INTO social_media_accounts (platform, description, profile_url, sort_order) VALUES
('YouTube', 'Watch tournament highlights, match replays, and creator content.', 'https://youtube.com/@arenaleague', 1),
('Instagram', 'Behind-the-scenes photos and community shoutouts.', 'https://instagram.com/arenaleague', 2),
('Discord', 'Join the community to chat with other players and get support.', 'https://discord.gg/arenaleague', 3);

-- ===== 1787800000_add_website_url_to_social_media_accounts.sql =====
-- Add website URL support to social media accounts, shown as an Explore button.

ALTER TABLE social_media_accounts
  ADD COLUMN website_url TEXT;

-- ===== 1787900000_add_logo_url_to_social_media_accounts.sql =====
-- Allow social media accounts to have an uploaded photo/logo, matching partners.logo_url.

ALTER TABLE social_media_accounts
  ADD COLUMN logo_url TEXT;

-- ===== 1788000000_restore_full_platform_schema.sql =====
-- Restores schema pieces that existed in the original Arena League platform
-- but were missing from this project's migration history (shop/coupons,
-- payment settings, slot locks, tournament schedules, referrals, milestone
-- rewards, and assorted tracking columns). Purely additive; safe to run on
-- top of the existing 8 migrations. Uses IF NOT EXISTS guards so it is also
-- safe to re-run against a database that already has some of these pieces.

-- ===================== player_profiles: referrals & birthday =====================

ALTER TABLE player_profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS birthday DATE;

UPDATE player_profiles SET referral_code = 'AP-' || UPPER(SUBSTRING(MD5(user_email || '-' || id::text), 1, 7))
WHERE referral_code IS NULL;

ALTER TABLE player_profiles ALTER COLUMN referral_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_player_profiles_referral_code ON player_profiles (referral_code);
CREATE INDEX IF NOT EXISTS idx_player_profiles_referred_by ON player_profiles (referred_by_player_id);

-- System placeholder player used to reserve slots without a real registrant.
INSERT INTO player_profiles (user_email, username, status, referral_code)
SELECT 'system-reserved@arenaleague.internal', 'Reserved', 'system', 'AP-SYSTEM'
WHERE NOT EXISTS (SELECT 1 FROM player_profiles WHERE user_email = 'system-reserved@arenaleague.internal');

-- ===================== match_results: kills =====================

ALTER TABLE match_results ADD COLUMN IF NOT EXISTS kills INT NOT NULL DEFAULT 0;

-- ===================== registrations: slots/teams/booking =====================

ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS slot_number INT,
  ADD COLUMN IF NOT EXISTS team_index INT,
  ADD COLUMN IF NOT EXISTS team_slot TEXT,
  ADD COLUMN IF NOT EXISTS in_game_name TEXT,
  ADD COLUMN IF NOT EXISTS booked_by_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_tournament_slot ON registrations (tournament_id, slot_number)
  WHERE slot_number IS NOT NULL;

-- ===================== slot_locks: temporary slot holds =====================

CREATE TABLE IF NOT EXISTS slot_locks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tournament_id BIGINT NOT NULL REFERENCES tournaments (id) ON DELETE CASCADE,
  slot_number INT NOT NULL,
  locked_by_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_slot_locks_tournament_slot ON slot_locks (tournament_id, slot_number);
CREATE INDEX IF NOT EXISTS idx_slot_locks_expires_at ON slot_locks (expires_at);

-- ===================== tournament_schedules: recurring tournament templates =====================

CREATE TABLE IF NOT EXISTS tournament_schedules (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id BIGINT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  mode_id BIGINT REFERENCES game_modes (id) ON DELETE SET NULL,
  title_template TEXT NOT NULL,
  daily_time TIME NOT NULL,
  max_participants INT NOT NULL DEFAULT 0,
  prize_pool NUMERIC(12, 2) NOT NULL DEFAULT 0,
  rules TEXT,
  banner_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sunday_special_on_sunday BOOLEAN NOT NULL DEFAULT FALSE,
  entry_coins INT NOT NULL DEFAULT 0,
  sunday_entry_coins INT NOT NULL DEFAULT 0,
  reserve_all_slots BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tournament_schedules_active ON tournament_schedules (is_active);

CREATE TABLE IF NOT EXISTS tournament_schedule_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  schedule_id BIGINT NOT NULL REFERENCES tournament_schedules (id) ON DELETE CASCADE,
  run_date DATE NOT NULL,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tournament_schedule_runs_unique ON tournament_schedule_runs (schedule_id, run_date);

-- ===================== Deposit mode + payment gateway + UPI settings =====================

CREATE TABLE IF NOT EXISTS deposit_mode_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  deposit_mode TEXT NOT NULL DEFAULT 'manual_upi',
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO deposit_mode_settings (deposit_mode)
SELECT 'manual_upi' WHERE NOT EXISTS (SELECT 1 FROM deposit_mode_settings);

CREATE TABLE IF NOT EXISTS upi_payment_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  upi_id TEXT NOT NULL,
  label TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  usage_count INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upi_payment_settings_active_sort ON upi_payment_settings (is_active, sort_order);

CREATE TABLE IF NOT EXISTS upi_rotation_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rotate_usage BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO upi_rotation_settings (rotate_usage)
SELECT TRUE WHERE NOT EXISTS (SELECT 1 FROM upi_rotation_settings);

CREATE TABLE IF NOT EXISTS payment_gateway_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gateway_name TEXT NOT NULL,
  api_key TEXT,
  api_secret TEXT,
  mode TEXT NOT NULL DEFAULT 'test',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  usage_count INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_gateway_settings_active_sort ON payment_gateway_settings (is_active, sort_order);

CREATE TABLE IF NOT EXISTS payment_gateway_rotation_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rotate_usage BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO payment_gateway_rotation_settings (rotate_usage)
SELECT FALSE WHERE NOT EXISTS (SELECT 1 FROM payment_gateway_rotation_settings);

-- ===================== wallet_transactions: gateway/manual deposit tracking =====================

ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS client_ref TEXT,
  ADD COLUMN IF NOT EXISTS match_id BIGINT REFERENCES matches (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_gateway_id BIGINT REFERENCES payment_gateway_settings (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS deposit_method TEXT,
  ADD COLUMN IF NOT EXISTS payer_upi_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_transactions_client_ref ON wallet_transactions (client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_match_id ON wallet_transactions (match_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_type_status_created ON wallet_transactions (type, status, created_at);

-- ===================== Arena Pass: milestone + referral rewards =====================

CREATE TABLE IF NOT EXISTS arena_pass_milestone_rewards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  milestone_type TEXT NOT NULL,
  coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  reward_year INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, milestone_type, reward_year)
);

CREATE TABLE IF NOT EXISTS arena_pass_referral_rewards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  referrer_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  referred_player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  subscription_id BIGINT REFERENCES arena_pass_subscriptions (id) ON DELETE SET NULL,
  referrer_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  referred_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  bonus_coupon_id BIGINT REFERENCES pass_coupons (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (referred_player_id)
);

CREATE INDEX IF NOT EXISTS idx_arena_pass_referral_rewards_referrer ON arena_pass_referral_rewards (referrer_player_id);

ALTER TABLE arena_pass_payment_orders
  ADD COLUMN IF NOT EXISTS duration_key TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN IF NOT EXISTS duration_months INT NOT NULL DEFAULT 1;

-- ===================== Store: categories, products, variants, addresses, orders =====================

CREATE TABLE IF NOT EXISTS store_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category_id BIGINT REFERENCES store_categories (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  gallery_urls TEXT,
  price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  original_price NUMERIC(12, 2),
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  stock_quantity INT NOT NULL DEFAULT 0,
  out_of_stock BOOLEAN NOT NULL DEFAULT FALSE,
  is_best_seller BOOLEAN NOT NULL DEFAULT FALSE,
  is_new_arrival BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_products_category_id ON store_products (category_id);
CREATE INDEX IF NOT EXISTS idx_store_products_active ON store_products (is_active);

CREATE TABLE IF NOT EXISTS store_product_variants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES store_products (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  options TEXT,
  price NUMERIC(12, 2),
  stock_quantity INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_product_variants_product_id ON store_product_variants (product_id);

CREATE TABLE IF NOT EXISTS store_addresses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  line1 TEXT NOT NULL,
  line2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_addresses_player_id ON store_addresses (player_id);

CREATE TABLE IF NOT EXISTS store_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  address_id BIGINT REFERENCES store_addresses (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'processing',
  payment_method TEXT NOT NULL DEFAULT 'wallet',
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  client_ref TEXT,
  wallet_transaction_id BIGINT REFERENCES wallet_transactions (id) ON DELETE SET NULL,
  shipping_full_name TEXT,
  shipping_phone TEXT,
  shipping_line1 TEXT,
  shipping_line2 TEXT,
  shipping_city TEXT,
  shipping_state TEXT,
  shipping_pincode TEXT,
  tracking_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_store_orders_client_ref ON store_orders (client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_store_orders_player_id ON store_orders (player_id);
CREATE INDEX IF NOT EXISTS idx_store_orders_status ON store_orders (status);

CREATE TABLE IF NOT EXISTS store_order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES store_orders (id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES store_products (id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_image_url TEXT,
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  quantity INT NOT NULL DEFAULT 1,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  variant_id BIGINT REFERENCES store_product_variants (id) ON DELETE SET NULL,
  variant_name TEXT,
  variant_options TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_order_items_order_id ON store_order_items (order_id);

CREATE TABLE IF NOT EXISTS player_wishlists (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES store_products (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, product_id)
);

-- ===================== Coupons: brands, orders, redemptions =====================

CREATE TABLE IF NOT EXISTS coupon_brands (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  logo_url TEXT,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  coins_per_ten_rupees INT NOT NULL DEFAULT 1,
  min_amount NUMERIC(12, 2) NOT NULL DEFAULT 10,
  max_amount NUMERIC(12, 2) NOT NULL DEFAULT 1000,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coupon_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  brand_id BIGINT NOT NULL REFERENCES coupon_brands (id) ON DELETE CASCADE,
  face_amount NUMERIC(12, 2) NOT NULL,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  amount_charged NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'wallet',
  coins_spent INT NOT NULL DEFAULT 0,
  cash_spent NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivery_email TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  redeem_code TEXT,
  client_ref TEXT,
  wallet_transaction_id BIGINT REFERENCES wallet_transactions (id) ON DELETE SET NULL,
  fulfilled_by TEXT,
  fulfilled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_coupon_orders_client_ref ON coupon_orders (client_ref) WHERE client_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_coupon_orders_player_id ON coupon_orders (player_id);
CREATE INDEX IF NOT EXISTS idx_coupon_orders_status ON coupon_orders (status);

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id BIGINT NOT NULL REFERENCES pass_coupons (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  tournament_id BIGINT REFERENCES tournaments (id) ON DELETE SET NULL,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_player_id ON coupon_redemptions (player_id);

-- ===================== Seed: store categories + a couple of coupon brands =====================

INSERT INTO store_categories (name, slug, image_url, sort_order) VALUES
('Peripherals', 'peripherals', '/assets/images/default.svg', 1),
('Apparel', 'apparel', '/assets/images/default.svg', 2)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO coupon_brands (name, logo_url, discount_percent, coins_per_ten_rupees, min_amount, max_amount, sort_order)
SELECT 'Amazon Pay', '/assets/images/default.svg', 5, 1, 10, 1000, 1
WHERE NOT EXISTS (SELECT 1 FROM coupon_brands WHERE name = 'Amazon Pay');

INSERT INTO coupon_brands (name, logo_url, discount_percent, coins_per_ten_rupees, min_amount, max_amount, sort_order)
SELECT 'Google Play', '/assets/images/default.svg', 3, 1, 10, 500, 2
WHERE NOT EXISTS (SELECT 1 FROM coupon_brands WHERE name = 'Google Play');

-- ===================== Tiered daily withdrawal limits (perk) =====================
-- Base (non-member) players get 2 withdrawal requests/day; every active
-- Arena Pass tier grants 3/day. Surfaced as a perk row on each paid tier.

INSERT INTO arena_pass_perks (plan_id, icon_key, title, description, sort_order)
SELECT p.id, 'arrow-up-circle', 'Priority withdrawals', '3 withdrawal requests per day instead of the standard 2.', 12
FROM arena_pass_plans p
WHERE NOT EXISTS (
  SELECT 1 FROM arena_pass_perks WHERE plan_id = p.id AND title = 'Priority withdrawals'
);

-- ==== Partner Program: player applications, admin approval, T&C acceptance, video hub ====
-- conditions acceptance, and a YouTube-style video hub for approved
-- partners (upload via Bakery Storage, likes/comments/views). Fully
-- separate from the existing sponsor/brand `partners` table.

CREATE TABLE partner_program_terms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  version INT NOT NULL,
  content TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_partner_program_terms_version ON partner_program_terms (version);
CREATE UNIQUE INDEX idx_partner_program_terms_one_active ON partner_program_terms (is_active) WHERE is_active = TRUE;

INSERT INTO partner_program_terms (version, content) VALUES
(1, E'1. You must be an active Arena League player in good standing to apply.\n2. Content submitted to the Partner Program video hub must be original or properly licensed.\n3. Arena League may feature, promote, or remove any submitted content at its discretion.\n4. Partner status can be revoked at any time for violating community guidelines or these terms.\n5. Any perks, badges, or revenue arrangements tied to partner status are subject to change with notice.');

CREATE TABLE partner_program_applications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  channel_name TEXT NOT NULL,
  platform_links TEXT,
  audience_size TEXT,
  pitch TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  terms_version_accepted INT NOT NULL REFERENCES partner_program_terms (version),
  terms_accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_by TEXT,
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_partner_program_applications_player ON partner_program_applications (player_id);
CREATE INDEX idx_partner_program_applications_status ON partner_program_applications (status);
-- A player may re-apply after a rejection, but only one pending/approved
-- application should exist at a time.
CREATE UNIQUE INDEX idx_partner_program_applications_active ON partner_program_applications (player_id)
  WHERE status IN ('pending', 'approved');

-- Denormalized flag for fast "is this player an approved partner" checks
-- without joining applications everywhere.
ALTER TABLE player_profiles ADD COLUMN IF NOT EXISTS is_program_partner BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE partner_program_videos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT,
  duration_seconds INT,
  status TEXT NOT NULL DEFAULT 'published',
  view_count INT NOT NULL DEFAULT 0,
  like_count INT NOT NULL DEFAULT 0,
  comment_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_partner_program_videos_player ON partner_program_videos (player_id);
CREATE INDEX idx_partner_program_videos_status_created ON partner_program_videos (status, created_at DESC);

CREATE TABLE partner_program_video_likes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  video_id BIGINT NOT NULL REFERENCES partner_program_videos (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (video_id, player_id)
);

CREATE TABLE partner_program_video_comments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  video_id BIGINT NOT NULL REFERENCES partner_program_videos (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_partner_program_video_comments_video ON partner_program_video_comments (video_id, created_at);

CREATE TABLE partner_program_video_views (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  video_id BIGINT NOT NULL REFERENCES partner_program_videos (id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (video_id, player_id)
);

CREATE INDEX idx_partner_program_video_views_video ON partner_program_video_views (video_id);

-- ===== 1788100000_partner_program_and_settings_upgrade.sql =====
-- Partner Program suspend/reactivate + video moderation audit, configurable
-- withdrawal daily limits per tier, and a general Platform Terms table.
-- Purely additive; safe to run on top of existing migrations.

-- ===================== player_profiles: partner status lifecycle =====================

ALTER TABLE player_profiles
  ADD COLUMN IF NOT EXISTS partner_status TEXT NOT NULL DEFAULT 'none';

-- Backfill from the existing boolean flag so current partners keep working.
UPDATE player_profiles SET partner_status = 'active'
WHERE is_program_partner = TRUE AND partner_status = 'none';

CREATE INDEX IF NOT EXISTS idx_player_profiles_partner_status ON player_profiles (partner_status);

-- ===================== partner_program_status_events: audit trail =====================

CREATE TABLE IF NOT EXISTS partner_program_status_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  reason TEXT,
  performed_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_partner_program_status_events_player ON partner_program_status_events (player_id, created_at DESC);

-- ===================== partner_program_videos: admin moderation =====================

ALTER TABLE partner_program_videos
  ADD COLUMN IF NOT EXISTS removed_by TEXT,
  ADD COLUMN IF NOT EXISTS removed_reason TEXT,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_partner_program_videos_status ON partner_program_videos (status);

-- ===================== withdrawal_limit_settings: configurable daily caps =====================

CREATE TABLE IF NOT EXISTS withdrawal_limit_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tier_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  daily_limit INT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  updated_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed with today's hard-coded values so behavior is unchanged until an
-- admin edits them: standard tier, plus one row per existing Arena Pass plan.
INSERT INTO withdrawal_limit_settings (tier_key, label, daily_limit, sort_order)
SELECT 'standard', 'Standard (no Arena Pass)', 2, 0
WHERE NOT EXISTS (SELECT 1 FROM withdrawal_limit_settings WHERE tier_key = 'standard');

INSERT INTO withdrawal_limit_settings (tier_key, label, daily_limit, sort_order)
SELECT 'arena_pass', 'Arena Pass member (any tier)', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM withdrawal_limit_settings WHERE tier_key = 'arena_pass');

-- ===================== platform_terms: general T&Cs / responsible-play disclosure =====================

CREATE TABLE IF NOT EXISTS platform_terms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  version INT NOT NULL,
  content TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_terms_version ON platform_terms (version);
CREATE INDEX IF NOT EXISTS idx_platform_terms_active ON platform_terms (is_active) WHERE is_active = TRUE;

INSERT INTO platform_terms (version, content, is_active, created_by)
SELECT 1,
  E'Arena League Platform Terms & Responsible Play Disclosure\n\n' ||
  E'1. Wallet & Deposits: Funds added to your Arena League wallet are held for entry fees, shop purchases, and Arena Pass ' ||
  E'subscriptions. Manual UPI deposits are reviewed by our team before crediting; gateway deposits are credited automatically ' ||
  E'once confirmed by the payment processor.\n\n' ||
  E'2. Withdrawals: Withdrawals can only draw on up to 30% of your total approved deposit balance at a time, and require a ' ||
  E'minimum number of matches played since your last approved deposit (scaled by deposit size). Daily withdrawal-request ' ||
  E'limits apply and vary by membership tier; current limits are shown on the Arena Pass page and enforced at request time.\n\n' ||
  E'3. Eligibility: You must keep your profile information accurate and complete. Arena League may pause wallet or ' ||
  E'withdrawal access to review suspicious activity.\n\n' ||
  E'4. Responsible Play: Only deposit what you can afford. Tournament entry fees and shop purchases are non-refundable ' ||
  E'once a match has started or an order has shipped, except where otherwise stated. Contact Support if you need help ' ||
  E'managing your play.\n\n' ||
  E'5. Changes: These terms may be updated from time to time; the version in effect at the time of a transaction governs ' ||
  E'that transaction.',
  TRUE,
  'system'
WHERE NOT EXISTS (SELECT 1 FROM platform_terms);

-- ===== 1788200000_add_room_credentials_to_tournaments.sql =====
-- Add room credentials (Room ID / Room Password) to tournaments for match room sharing
ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS room_id TEXT,
  ADD COLUMN IF NOT EXISTS room_password TEXT;

-- ===== 1788300000_arena_platform_feature_upgrade.sql =====
-- Arena Esports Tournament Platform feature upgrade: mode/type/team-size
-- hierarchy per game, tournament tier categories (Saturday/Sunday Special,
-- Premium, Challenger, Elite, Creator) with Sunday-Special join caps,
-- per-tier withdrawal amount caps + count caps + pending cancel window,
-- per-kill payout rate on matches, combined slot-booking payout routing,
-- quest-coin 28-day expiry support, and deposit session expiry.
-- Purely additive; safe to run on top of the existing schema.

-- ===================== game_modes: mode/type hierarchy =====================
-- name = mode (Battle Royale, Clash Squad, Lone Wolf, Gun Pro, Sneeky Sniper...)
-- type = sub-variant (Per Kill, Survival, Normal, Headshot, Desert Eagle, ...)
-- team_size already exists (1/2/4 etc.); total_players lets admin define the
-- full lobby size independent of team size (e.g. Battle Royale Squad = 4-player
-- teams but 48 total players in the lobby).
ALTER TABLE game_modes
  ADD COLUMN IF NOT EXISTS mode_type TEXT NOT NULL DEFAULT 'Normal',
  ADD COLUMN IF NOT EXISTS team_size_label TEXT,
  ADD COLUMN IF NOT EXISTS total_players INT;

COMMENT ON COLUMN game_modes.name IS 'Mode name, e.g. Battle Royale, Clash Squad, Lone Wolf, Gun Pro, Sneeky Sniper, Sunday Special, Weekend Special.';
COMMENT ON COLUMN game_modes.mode_type IS 'Type/variant within the mode, e.g. Per Kill, Survival, Normal, Headshot, Desert Eagle, M1887, UMP.';

-- ===================== tournaments: tier category + join caps =====================
-- category drives eligibility rules on top of the existing per-tier
-- tournament_tier_eligibility table:
--   regular            - open tournament, no tier gating
--   saturday_special    - Weekend Special (Saturdays), all modes/types/team sizes
--   sunday_special      - Sunday Special, Battle Royale only, Solo only, capped joins
--   premium             - Normal/Basic Pass, Pro Pass, Elite Pass members only
--   challenger          - Clash Squad & Lone Wolf only, Pro Pass & Elite Pass only
--   elite               - Elite Pass members only
--   creator             - approved creators only
ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'regular',
  ADD COLUMN IF NOT EXISTS type_name TEXT,
  ADD COLUMN IF NOT EXISTS team_size_override INT,
  ADD COLUMN IF NOT EXISTS per_kill_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_tournaments_category ON tournaments (category);

-- Backfill existing Sunday Special tournaments (legacy is_sunday_special
-- flag) into the new category column so eligibility/join-cap logic applies
-- to them without any manual admin re-tagging.
UPDATE tournaments SET category = 'sunday_special'
WHERE is_sunday_special = TRUE AND category = 'regular';

-- Sunday Special join caps: max 5 joins/day for Normal & Normal/Basic Pass
-- players, max 7/day for Pro Pass & Elite Pass players, tracked per player
-- per calendar day so the count resets daily.
CREATE TABLE IF NOT EXISTS sunday_special_join_counters (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  join_date DATE NOT NULL,
  join_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (player_id, join_date)
);

-- ===================== tournament_schedules: category + weekday recurrence =====================
ALTER TABLE tournament_schedules
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'regular',
  ADD COLUMN IF NOT EXISTS type_name TEXT,
  ADD COLUMN IF NOT EXISTS team_size_override INT,
  ADD COLUMN IF NOT EXISTS per_kill_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recurs_monday BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recurs_tuesday BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recurs_wednesday BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recurs_thursday BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recurs_friday BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS recurs_saturday BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS recurs_sunday BOOLEAN NOT NULL DEFAULT FALSE;

-- Backfill: existing Sunday-Special-on-Sunday schedules only ever ran on
-- Sunday; existing weekday schedules keep running Mon-Fri as before.
UPDATE tournament_schedules
SET recurs_sunday = TRUE, recurs_monday = FALSE, recurs_tuesday = FALSE, recurs_wednesday = FALSE,
    recurs_thursday = FALSE, recurs_friday = FALSE, recurs_saturday = FALSE, category = 'sunday_special'
WHERE sunday_special_on_sunday = TRUE AND entry_coins = 0 AND sunday_entry_coins > 0;

-- Lets admin cancel every schedule-generated tournament for a single
-- upcoming calendar date at once, per game, without deleting the schedule.
CREATE TABLE IF NOT EXISTS tournament_schedule_day_cancellations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  game_id BIGINT NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  cancel_date DATE NOT NULL,
  reason TEXT,
  cancelled_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, cancel_date)
);

-- ===================== membership tiers: explicit "Normal" default row =====================
-- Normal is the always-available, non-paid default tier (no subscription
-- row required); the three paid tiers already exist as arena_pass_plans
-- (pass = Normal/Basic Pass, pro = Pro Pass, elite = Elite Pass). This row
-- lets admin manage Normal-tier perks (withdrawal caps, Sunday Special join
-- limit) the same way as the paid tiers.
ALTER TABLE arena_pass_plans
  ADD COLUMN IF NOT EXISTS is_free_tier BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS daily_withdrawal_cap NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS daily_withdrawal_request_cap INT,
  ADD COLUMN IF NOT EXISTS sunday_special_join_cap INT;

INSERT INTO arena_pass_plans (
  name, price, billing_period, discount_percent, discount_cap, monthly_coupon_count, monthly_coupon_value,
  early_access_minutes, is_active, sort_order, tier_key, badge_label, badge_style, is_most_popular,
  discounted_entries_per_month, has_exclusive_tournaments, has_leaderboard, has_partner_deals,
  has_priority_notifications, has_profile_customization, is_free_tier,
  daily_withdrawal_cap, daily_withdrawal_request_cap, sunday_special_join_cap
)
SELECT 'Normal', 0, 'monthly', 0, 0, 0, 0, 0, TRUE, 0, 'normal', 'Normal', 'gradient-violet-blue', FALSE,
  0, FALSE, FALSE, FALSE, FALSE, FALSE, TRUE,
  2000, 2, 5
WHERE NOT EXISTS (SELECT 1 FROM arena_pass_plans WHERE tier_key = 'normal');

-- Set the plan-defined withdrawal caps/limits for the three paid tiers to
-- match the platform's tiered withdrawal rules.
UPDATE arena_pass_plans SET daily_withdrawal_cap = 2500, daily_withdrawal_request_cap = 2, sunday_special_join_cap = 5 WHERE tier_key = 'pass';
UPDATE arena_pass_plans SET daily_withdrawal_cap = 3000, daily_withdrawal_request_cap = 3, sunday_special_join_cap = 7 WHERE tier_key = 'pro';
UPDATE arena_pass_plans SET daily_withdrawal_cap = 5000, daily_withdrawal_request_cap = 3, sunday_special_join_cap = 7 WHERE tier_key = 'elite';

-- ===================== wallet: fee, pending-cancel window, min balance =====================
-- Every deposit/withdrawal applies a 0.52% platform fee internally, though
-- the fee shown to players in the UI is always displayed as 0.5% (fee_amount
-- is the real 0.52% charge; display_fee_amount is the rounded 0.5% players see).
ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS display_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS cancellable_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS session_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS utr_number TEXT;

-- Backfill net_amount for existing rows so old data keeps working with the
-- new column present.
UPDATE wallet_transactions SET net_amount = amount WHERE net_amount IS NULL;

-- ===================== match_results: link payouts to the booking player =====================
-- When one player books multiple slots (for themself + friends) in the same
-- match, all winnings earned across every one of those slots must combine
-- into a single wallet credit for the player who made the booking. Records
-- the resolved payout recipient right on the result row for auditability.
ALTER TABLE match_results
  ADD COLUMN IF NOT EXISTS payout_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kill_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rank_prize_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_payout NUMERIC(12, 2) NOT NULL DEFAULT 0;

-- ===================== coin_transactions: 28-day expiry =====================
-- Earned coins (positive amounts) expire 28 days after being minted; spends
-- (negative amounts) always apply regardless of age. expires_at is set for
-- earn-type rows so an admin/report can see exactly when a batch expires.
ALTER TABLE coin_transactions
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE coin_transactions SET expires_at = created_at + INTERVAL '28 days' WHERE expires_at IS NULL AND amount > 0;

CREATE INDEX IF NOT EXISTS idx_coin_transactions_expires_at ON coin_transactions (expires_at);

-- ===================== player_profiles: approved creator flag =====================
ALTER TABLE player_profiles
  ADD COLUMN IF NOT EXISTS is_approved_creator BOOLEAN NOT NULL DEFAULT FALSE;

-- ===== 1788400000_wallet_payment_performance_indexes.sql =====
-- Performance migration for the wallet/payment system. Adds composite
-- indexes that match the actual WHERE clauses used by the hottest wallet
-- queries (balance lookup, daily withdrawal caps, admin review queues,
-- deposit method breakdowns, and active Arena Pass tier lookups), so
-- Postgres can satisfy them with a single index scan instead of scanning
-- and filtering the full wallet_transactions table.

-- loadWalletBalance / createWalletRequest / loadWithdrawalEligibility all
-- filter wallet_transactions by player_id + status + type, and the
-- withdrawal-cap checks additionally scope by created_at (today). This
-- composite index covers all of them without needing the single-column
-- indexes to be combined at query time.
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_player_status_type_created
  ON wallet_transactions (player_id, status, type, created_at);

-- loadAllWalletRequests / loadPendingDeposits (admin review queues) filter
-- by type + status and order by created_at desc. The base schema migration
-- already creates a non-DESC version of this index (idx_wallet_transactions_type_status_created),
-- so this adds a DESC-ordered variant under a distinct name instead of
-- clashing with it.
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_type_status_created_desc
  ON wallet_transactions (type, status, created_at DESC);

-- loadMonthlyDepositReport / loadMonthlyDepositReportExport / loadPendingDeposits
-- filter approved/manual_upi deposits by deposit_method within a date range.
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_deposit_method
  ON wallet_transactions (deposit_method)
  WHERE type = 'deposit';

-- Active Arena Pass subscription lookup (used on every wallet action to
-- resolve the player's tier) filters by player_id + status and orders by
-- current_period_end.
CREATE INDEX IF NOT EXISTS idx_arena_pass_subscriptions_player_status_period
  ON arena_pass_subscriptions (player_id, status, current_period_end DESC);

-- Registrations lookup by player_id, used by withdrawal-eligibility style
-- reporting joins against matches/tournaments.
CREATE INDEX IF NOT EXISTS idx_registrations_player_tournament
  ON registrations (player_id, tournament_id);

-- ===== 1788500000_wallet_transfers_creators_payments_upgrade.sql =====
-- Wallet-to-wallet transfers, Creators Program lifecycle overhaul, and a
-- gateway-agnostic payments framework. Purely additive; safe to run on top
-- of existing migrations.

-- ===================== deposits: minimum raised to 51 =====================
-- Minimum deposit amount moves from 50 to 51; the 0.52% real fee / 0.5%
-- displayed fee split (fee_amount vs display_fee_amount) is unchanged.
-- (Enforced in createDepositRequest.ts; no schema constraint existed for the
-- old minimum, so nothing to alter here beyond this note.)

-- ===================== wallet_transactions: wallet-to-wallet transfers =====================
-- Adds 'transfer_out' / 'transfer_in' wallet_transactions.type values (enforced
-- in app code, no CHECK constraint existed previously so nothing to relax).
-- A transfer_out row on the sender is linked to its mirrored transfer_in row
-- on the recipient via transfer_pair_id, and counterparty_player_id records
-- who is on the other side of the transfer for both rows.
ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS counterparty_player_id BIGINT REFERENCES player_profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS transfer_pair_id BIGINT;

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_counterparty ON wallet_transactions (counterparty_player_id);
CREATE INDEX IF NOT EXISTS idx_wallet_transactions_transfer_pair ON wallet_transactions (transfer_pair_id);

-- ===================== creators program: video lifecycle =====================
-- Distinguishes admin-uploaded (permanent, unlimited) videos from
-- creator-uploaded (rate-limited, auto-expiring) videos.
ALTER TABLE partner_program_videos
  ADD COLUMN IF NOT EXISTS uploaded_by_role TEXT NOT NULL DEFAULT 'creator',
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

-- Backfill: existing videos were uploaded by partners/creators; give them an
-- expiry 28 days after their original upload so the new rule applies
-- retroactively but doesn't instantly wipe history that's already older.
UPDATE partner_program_videos
SET expires_at = created_at + INTERVAL '28 days'
WHERE expires_at IS NULL AND uploaded_by_role = 'creator' AND status = 'published';

CREATE INDEX IF NOT EXISTS idx_partner_program_videos_expires_at ON partner_program_videos (expires_at)
  WHERE expires_at IS NOT NULL;

-- ===================== creators program: image + poll post feed =====================
-- Separate from the video hub. Admins and approved creators can publish an
-- image with an attached poll; other creators/players can view and vote.
-- Reuses the existing polls/poll_options/poll_votes tables.
CREATE TABLE IF NOT EXISTS creator_feed_posts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES player_profiles (id) ON DELETE CASCADE,
  author_role TEXT NOT NULL DEFAULT 'creator',
  caption TEXT,
  image_url TEXT NOT NULL,
  poll_id BIGINT REFERENCES polls (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'published',
  removed_by TEXT,
  removed_reason TEXT,
  removed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_feed_posts_player ON creator_feed_posts (player_id);
CREATE INDEX IF NOT EXISTS idx_creator_feed_posts_status_created ON creator_feed_posts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_creator_feed_posts_poll_id ON creator_feed_posts (poll_id);

-- ===================== payments framework: gateway-agnostic, deposit + payout =====================
-- provider identifies the integration family (razorpay/cashfree/stripe/other);
-- supports_deposits / supports_payouts let one gateway row cover collection
-- and/or payout capability so the same settings + rotation logic can later
-- route both deposits and withdrawal payouts. extra_config holds any
-- provider-specific, non-secret configuration (e.g. webhook path, account id)
-- as JSON so new providers don't need schema changes.
ALTER TABLE payment_gateway_settings
  ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS supports_deposits BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS supports_payouts BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_primary_payout BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS extra_config JSONB;

-- Only one gateway can be the primary payout gateway at a time (mirrors the
-- existing single-primary-deposit-gateway constraint).
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_gateway_settings_primary_payout
  ON payment_gateway_settings (is_primary_payout) WHERE is_primary_payout = TRUE;

CREATE INDEX IF NOT EXISTS idx_payment_gateway_settings_provider ON payment_gateway_settings (provider);

-- Payout routing/rotation mirrors payment_gateway_rotation_settings but is
-- scoped to payout-capable gateways so deposit and payout rotation can be
-- controlled independently.
CREATE TABLE IF NOT EXISTS payout_gateway_rotation_settings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  rotate_usage BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO payout_gateway_rotation_settings (rotate_usage)
SELECT FALSE WHERE NOT EXISTS (SELECT 1 FROM payout_gateway_rotation_settings);

-- ===== landing page content =====
-- Tournament platform marketing site content schema

CREATE TABLE
  site_settings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    site_name TEXT NOT NULL DEFAULT 'Arena League',
    hero_headline TEXT NOT NULL DEFAULT 'The Most Trusted Tournament Platform',
    hero_subtext TEXT NOT NULL DEFAULT 'Compete in fair, skill-based tournaments across Free Fire, BGMI, Call of Duty and more. Win real prizes and withdraw instantly.',
    hero_primary_cta_label TEXT NOT NULL DEFAULT 'Download Now',
    hero_primary_cta_url TEXT NOT NULL DEFAULT '#download',
    hero_secondary_cta_label TEXT NOT NULL DEFAULT 'View Tournaments',
    hero_secondary_cta_url TEXT NOT NULL DEFAULT '#tournaments',
    trust_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    games_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    tournaments_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    featured_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    partner_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    comparison_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    faq_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    footer_text TEXT NOT NULL DEFAULT 'All rights reserved.',
    legal_notice TEXT NOT NULL DEFAULT 'Arena League and all associated tournament names, brands, and content are trademarks and property of Arena League. Unauthorized use, reproduction, or distribution is strictly prohibited.',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

INSERT INTO
  site_settings (site_name, hero_headline, hero_subtext)
VALUES
  (
    'Arena League',
    'The Most Trusted Tournament Platform',
    'Compete in fair, skill-based tournaments across Free Fire, BGMI, Call of Duty and more. Win real prizes and withdraw instantly.'
  );

CREATE TABLE
  trust_badges (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    icon TEXT NOT NULL DEFAULT 'ShieldCheck',
    label TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_trust_badges_sort ON trust_badges (sort_order);

INSERT INTO
  trust_badges (icon, label, sort_order)
VALUES
  ('ShieldCheck', 'FairPlay Verified', 1),
  ('Zap', 'Instant Withdrawals', 2),
  ('Lock', 'Secure Wallet', 3),
  ('Headset', '24x7 Support', 4);

CREATE TABLE
  stat_tiles (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    value TEXT NOT NULL,
    label TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_stat_tiles_sort ON stat_tiles (sort_order);

INSERT INTO
  stat_tiles (value, label, sort_order)
VALUES
  ('5L+', 'Active Players', 1),
  ('20,00,000+', 'Matches Played', 2),
  ('₹2Cr+', 'Prizes Paid Out', 3),
  ('24x7', 'Instant Withdrawals', 4);

CREATE TABLE
  site_games (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Gamepad2',
    image_url TEXT,
    description TEXT NOT NULL DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_site_games_sort ON site_games (sort_order);

INSERT INTO
  site_games (name, icon, description, sort_order)
VALUES
  ('Free Fire', 'Flame', 'Daily solo, duo and squad tournaments with fast-paced Battle Royale action.', 1),
  ('BGMI', 'Crosshair', 'Competitive Battle Royale tournaments with classic and TDM modes.', 2),
  ('Call of Duty Mobile', 'Target', 'Multiplayer and Battle Royale tournaments across ranked lobbies.', 3),
  ('Valorant', 'Swords', 'Tactical 5v5 tournaments for squads chasing the top of the leaderboard.', 4);

CREATE TABLE
  tournament_categories (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    schedule_text TEXT NOT NULL DEFAULT '',
    prize_pool TEXT NOT NULL DEFAULT '',
    entry_fee TEXT NOT NULL DEFAULT 'Free',
    fair_play_badge TEXT NOT NULL DEFAULT 'FairPlay Verified',
    icon TEXT NOT NULL DEFAULT 'Trophy',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_tournament_categories_sort ON tournament_categories (sort_order);

INSERT INTO
  tournament_categories (name, description, schedule_text, prize_pool, entry_fee, sort_order)
VALUES
  (
    'Daily Free Matches',
    'Jump into free-to-play daily matches, perfect for warming up and climbing the leaderboard.',
    'Every day, multiple slots',
    '₹5,000',
    'Free',
    1
  ),
  (
    'Sunday Special Matches',
    'Weekend showdown with bigger prize pools and higher stakes for top squads.',
    'Every Sunday, 8:00 PM',
    '₹25,000',
    '₹29',
    2
  ),
  (
    'Weekly Special Matches',
    'A week-long competitive grind culminating in a championship finale.',
    'Every Friday, 9:00 PM',
    '₹50,000',
    '₹49',
    3
  );

CREATE TABLE
  featured_tournament (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'Squad Showdown',
    game_name TEXT NOT NULL DEFAULT 'Free Fire',
    prize_pool TEXT NOT NULL DEFAULT '₹50,000',
    entry_fee TEXT NOT NULL DEFAULT '₹49',
    players_joined INT NOT NULL DEFAULT 640,
    players_capacity INT NOT NULL DEFAULT 800,
    starts_at TEXT NOT NULL DEFAULT 'Today, 9:00 PM',
    is_live BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

INSERT INTO
  featured_tournament (title, game_name, prize_pool, entry_fee, players_joined, players_capacity, starts_at)
VALUES
  ('Squad Showdown', 'Free Fire', '₹50,000', '₹49', 640, 800, 'Today, 9:00 PM');

CREATE TABLE
  partner_program (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    headline TEXT NOT NULL DEFAULT 'Become a Partner & Earn',
    description TEXT NOT NULL DEFAULT 'Join our Partner Program and earn commissions by growing the community.',
    cta_label TEXT NOT NULL DEFAULT 'Apply Now',
    cta_url TEXT NOT NULL DEFAULT '#partner-apply',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

INSERT INTO
  partner_program (headline, description)
VALUES
  (
    'Become a Partner & Earn',
    'Join our Partner Program and earn commissions by growing the community, hosting tournaments, and referring new players.'
  );

CREATE TABLE
  partner_benefits (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    icon TEXT NOT NULL DEFAULT 'Coins',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_partner_benefits_sort ON partner_benefits (sort_order);

INSERT INTO
  partner_benefits (icon, title, description, sort_order)
VALUES
  ('Coins', 'Recurring Commissions', 'Earn a share of revenue from every player you bring in.', 1),
  ('Users', 'Community Tools', 'Get dashboards and tools to manage and grow your community.', 2),
  ('Zap', 'Fast Payouts', 'Get your partner earnings paid out instantly, every time.', 3);

CREATE TABLE
  recommended_features (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    label TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_recommended_features_sort ON recommended_features (sort_order);

INSERT INTO
  recommended_features (label, sort_order)
VALUES
  ('FairPlay Matchmaking', 1),
  ('Instant Wallet Withdrawals', 2),
  ('100% Real Skill Matches', 3),
  ('Segregated User Wallets', 4),
  ('24x7 Premium Support', 5),
  ('Daily Cash Tournaments', 6);

CREATE TABLE
  other_platforms_drawbacks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    label TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_other_platforms_sort ON other_platforms_drawbacks (sort_order);

INSERT INTO
  other_platforms_drawbacks (label, sort_order)
VALUES
  ('Unfair Bot Matches', 1),
  ('Delayed Withdrawals (Days)', 2),
  ('Mixed Skill Matchmaking', 3),
  ('Shared Wallet Risks', 4),
  ('Slow or No Support', 5),
  ('Limited Cash Contests', 6);

CREATE TABLE
  faq_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_faq_items_sort ON faq_items (sort_order);

INSERT INTO
  faq_items (question, answer, sort_order)
VALUES
  (
    'Is it free to join Arena League?',
    'Yes, downloading and creating an account is completely free. Some tournaments have a small entry fee that contributes to the prize pool.',
    1
  ),
  (
    'How fast are withdrawals processed?',
    'Withdrawals from your wallet are processed instantly in most cases, typically within seconds to a couple of minutes.',
    2
  ),
  (
    'Are matches really fair and cheat-free?',
    'Every match runs through our anti-cheat detection system and FairPlay matchmaking, pairing you with players of similar skill level.',
    3
  ),
  (
    'Which games can I play tournaments for?',
    'We currently support Free Fire, BGMI, Call of Duty Mobile, Valorant, and more games are added regularly.',
    4
  ),
  (
    'How do I become a partner?',
    'Head to the Partner Program section and click Apply Now, our team will review your application and reach out.',
    5
  );

CREATE TABLE
  social_links (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    platform TEXT NOT NULL,
    url TEXT NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_social_links_sort ON social_links (sort_order);

INSERT INTO
  social_links (platform, url, sort_order)
VALUES
  ('instagram', 'https://instagram.com/arenaleague', 1),
  ('twitter', 'https://x.com/arenaleague', 2),
  ('youtube', 'https://youtube.com/@arenaleague', 3),
  ('discord', 'https://discord.gg/arenaleague', 4),
  ('facebook', 'https://facebook.com/arenaleague', 5);

CREATE TABLE
  contact_info (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    support_email TEXT NOT NULL DEFAULT 'support@arenaleague.gg',
    support_phone TEXT NOT NULL DEFAULT '+1 (800) 555-0199',
    address_line TEXT NOT NULL DEFAULT '221 Championship Way, Suite 400, Austin, TX 78701, USA',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

INSERT INTO
  contact_info (support_email, support_phone, address_line)
VALUES
  ('support@arenaleague.gg', '+1 (800) 555-0199', '221 Championship Way, Suite 400, Austin, TX 78701, USA');
