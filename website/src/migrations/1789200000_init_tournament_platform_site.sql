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
  games (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'Gamepad2',
    image_url TEXT,
    description TEXT NOT NULL DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW ()
  );

CREATE INDEX idx_games_sort ON games (sort_order);

INSERT INTO
  games (name, icon, description, sort_order)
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
