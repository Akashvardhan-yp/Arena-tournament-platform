<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddTournamentClientFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournaments
            ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'regular' AFTER is_igl,
            ADD COLUMN is_sunday_special TINYINT(1) NOT NULL DEFAULT 0 AFTER category,
            ADD COLUMN entry_coins INT UNSIGNED NOT NULL DEFAULT 0 AFTER is_sunday_special,
            ADD COLUMN arena_pass_eligible TINYINT(1) NOT NULL DEFAULT 0 AFTER entry_coins,
            ADD COLUMN arena_pass_early_access TINYINT(1) NOT NULL DEFAULT 0 AFTER arena_pass_eligible,
            ADD COLUMN per_kill_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER arena_pass_early_access,
            ADD COLUMN team_size_override SMALLINT UNSIGNED NULL AFTER per_kill_amount_paise");
        $this->db->query("ALTER TABLE game_modes
            ADD COLUMN mode_type VARCHAR(40) NOT NULL DEFAULT 'standard' AFTER team_size");
        $this->db->query("UPDATE tournaments SET is_sunday_special=1, category='sunday_special' WHERE category='regular' AND is_sunday_special=1");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE game_modes DROP COLUMN mode_type");
        $this->db->query("ALTER TABLE tournaments
            DROP COLUMN team_size_override,
            DROP COLUMN per_kill_amount_paise,
            DROP COLUMN arena_pass_early_access,
            DROP COLUMN arena_pass_eligible,
            DROP COLUMN entry_coins,
            DROP COLUMN is_sunday_special,
            DROP COLUMN category");
    }
}
