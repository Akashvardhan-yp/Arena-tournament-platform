<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;

class AddArenaPassMilestoneClaims extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE player_profiles ADD COLUMN birthday DATE NULL");
        $this->db->query("CREATE TABLE IF NOT EXISTS arena_pass_milestone_claims (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            player_id BIGINT UNSIGNED NOT NULL,
            subscription_id BIGINT UNSIGNED NOT NULL,
            milestone_type ENUM('birthday','anniversary') NOT NULL,
            reward_year SMALLINT UNSIGNED NOT NULL,
            coupon_id BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_pass_milestone_player_year(player_id,milestone_type,reward_year),
            CONSTRAINT fk_pass_milestone_player FOREIGN KEY(player_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
            CONSTRAINT fk_pass_milestone_subscription FOREIGN KEY(subscription_id) REFERENCES arena_pass_subscriptions(id) ON DELETE CASCADE,
            CONSTRAINT fk_pass_milestone_coupon FOREIGN KEY(coupon_id) REFERENCES pass_coupons(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    public function down(): void
    {
        $this->db->query('DROP TABLE IF EXISTS arena_pass_milestone_claims');
        $this->db->query('ALTER TABLE player_profiles DROP COLUMN birthday');
    }
}
