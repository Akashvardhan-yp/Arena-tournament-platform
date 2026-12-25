<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class AddProfilesReferralsAffiliatesAndTransfers extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE player_profiles ADD COLUMN favorite_game_id BIGINT UNSIGNED NULL, ADD COLUMN referral_code VARCHAR(24) NULL, ADD COLUMN referral_count INT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN referral_earnings_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN total_kills BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN last_active_at DATETIME NULL, ADD UNIQUE KEY uq_profile_referral_code(referral_code), ADD CONSTRAINT fk_profile_favorite_game FOREIGN KEY(favorite_game_id) REFERENCES games(id) ON DELETE SET NULL");
        $this->db->query("ALTER TABLE economy_settings ADD COLUMN transfer_fee_basis_points INT UNSIGNED NOT NULL DEFAULT 52");
        $this->db->query("ALTER TABLE tournaments ADD COLUMN category_id BIGINT UNSIGNED NULL, ADD CONSTRAINT fk_tournament_category FOREIGN KEY(category_id) REFERENCES tournament_categories(id) ON DELETE SET NULL");
        $this->db->query("CREATE TABLE IF NOT EXISTS referrals (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            referrer_player_id BIGINT UNSIGNED NOT NULL,
            referred_player_id BIGINT UNSIGNED NOT NULL,
            referral_code VARCHAR(24) NOT NULL,
            status ENUM('pending','qualified','rewarded','rejected') NOT NULL DEFAULT 'pending',
            qualified_month CHAR(7) NULL,
            reward_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            qualified_at DATETIME NULL,
            rewarded_at DATETIME NULL,
            UNIQUE KEY uq_referral_referred(referred_player_id),
            KEY idx_referral_month(qualified_month,status),
            CONSTRAINT fk_referral_referrer FOREIGN KEY(referrer_player_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
            CONSTRAINT fk_referral_referred FOREIGN KEY(referred_player_id) REFERENCES player_profiles(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS affiliate_videos (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            player_id BIGINT UNSIGNED NOT NULL,
            url VARCHAR(2048) NOT NULL,
            platform VARCHAR(40) NULL,
            status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
            view_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
            payout_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
            review_note TEXT NULL,
            reviewed_by BIGINT UNSIGNED NULL,
            reviewed_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            KEY idx_affiliate_video_status(status,created_at),
            CONSTRAINT fk_affiliate_video_player FOREIGN KEY(player_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
            CONSTRAINT fk_affiliate_video_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS wallet_transfers (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            sender_user_id BIGINT UNSIGNED NOT NULL,
            recipient_user_id BIGINT UNSIGNED NOT NULL,
            amount_paise BIGINT UNSIGNED NOT NULL,
            fee_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
            deposit_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
            winnings_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
            status ENUM('completed','reversed','failed') NOT NULL DEFAULT 'completed',
            idempotency_key VARCHAR(100) NOT NULL,
            note VARCHAR(255) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_transfer_sender_idempotency(sender_user_id,idempotency_key),
            KEY idx_transfer_recipient(recipient_user_id,created_at),
            CONSTRAINT fk_transfer_sender FOREIGN KEY(sender_user_id) REFERENCES users(id) ON DELETE RESTRICT,
            CONSTRAINT fk_transfer_recipient FOREIGN KEY(recipient_user_id) REFERENCES users(id) ON DELETE RESTRICT,
            CHECK(sender_user_id<>recipient_user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS affiliate_settings (
            id TINYINT UNSIGNED PRIMARY KEY,
            is_enabled TINYINT(1) NOT NULL DEFAULT 0,
            rate_per_1000_views_paise BIGINT UNSIGNED NOT NULL DEFAULT 5000,
            minimum_views INT UNSIGNED NOT NULL DEFAULT 500,
            maximum_payout_per_video_paise BIGINT UNSIGNED NOT NULL DEFAULT 200000,
            approval_required TINYINT(1) NOT NULL DEFAULT 1,
            payout_bucket ENUM('winnings','bonus') NOT NULL DEFAULT 'winnings',
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("INSERT IGNORE INTO affiliate_settings (id) VALUES (1)");
    }
    public function down(): void
    {
        $this->db->query('DROP TABLE IF EXISTS affiliate_settings');
        $this->db->query('DROP TABLE IF EXISTS wallet_transfers');
        $this->db->query('DROP TABLE IF EXISTS affiliate_videos');
        $this->db->query('DROP TABLE IF EXISTS referrals');
        $this->db->query('ALTER TABLE tournaments DROP FOREIGN KEY fk_tournament_category, DROP COLUMN category_id');
        $this->db->query('ALTER TABLE economy_settings DROP COLUMN transfer_fee_basis_points');
        $this->db->query('ALTER TABLE player_profiles DROP FOREIGN KEY fk_profile_favorite_game, DROP INDEX uq_profile_referral_code, DROP COLUMN last_active_at, DROP COLUMN total_kills, DROP COLUMN referral_earnings_paise, DROP COLUMN referral_count, DROP COLUMN referral_code, DROP COLUMN favorite_game_id');
    }
}
