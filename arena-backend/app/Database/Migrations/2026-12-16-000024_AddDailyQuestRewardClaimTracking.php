<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddDailyQuestRewardClaimTracking extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE daily_quests
            ADD COLUMN quest_reward_claimed TINYINT(1) NOT NULL DEFAULT 0 AFTER claimed,
            ADD COLUMN quest_reward_claimed_at DATETIME NULL AFTER claimed_at");
        $this->db->query("ALTER TABLE coin_transactions
            ADD COLUMN expires_at DATETIME NULL AFTER reference_note,
            ADD KEY idx_coin_expiry(player_id,expires_at)");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE coin_transactions
            DROP INDEX idx_coin_expiry,
            DROP COLUMN expires_at");
        $this->db->query("ALTER TABLE daily_quests
            DROP COLUMN quest_reward_claimed_at,
            DROP COLUMN quest_reward_claimed");
    }
}
