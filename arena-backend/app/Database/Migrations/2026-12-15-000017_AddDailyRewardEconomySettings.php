<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class AddDailyRewardEconomySettings extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE economy_settings ADD COLUMN daily_checkin_coins INT UNSIGNED NOT NULL DEFAULT 25, ADD COLUMN daily_streak_bonus_coins INT UNSIGNED NOT NULL DEFAULT 5, ADD COLUMN referral_reward_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN referral_qualifying_deposit_paise BIGINT UNSIGNED NOT NULL DEFAULT 5000");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE economy_settings DROP COLUMN referral_qualifying_deposit_paise, DROP COLUMN referral_reward_paise, DROP COLUMN daily_streak_bonus_coins, DROP COLUMN daily_checkin_coins");
    }
}
