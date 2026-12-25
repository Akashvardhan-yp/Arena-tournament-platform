<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddTournamentClientFields extends Migration
{
    public function up(): void
    {
        $columns = [
            'category' => "ADD COLUMN category VARCHAR(32) NOT NULL DEFAULT 'regular' AFTER is_igl",
            'is_sunday_special' => "ADD COLUMN is_sunday_special TINYINT(1) NOT NULL DEFAULT 0",
            'entry_coins' => "ADD COLUMN entry_coins INT UNSIGNED NOT NULL DEFAULT 0",
            'arena_pass_eligible' => "ADD COLUMN arena_pass_eligible TINYINT(1) NOT NULL DEFAULT 0",
            'arena_pass_early_access' => "ADD COLUMN arena_pass_early_access TINYINT(1) NOT NULL DEFAULT 0",
            'per_kill_amount_paise' => "ADD COLUMN per_kill_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0",
            'team_size_override' => "ADD COLUMN team_size_override SMALLINT UNSIGNED NULL",
        ];
        foreach ($columns as $name => $definition) {
            if (!$this->db->fieldExists($name, 'tournaments')) {
                $this->db->query('ALTER TABLE tournaments '.$definition);
            }
        }
        if (!$this->db->fieldExists('mode_type', 'game_modes')) {
            $this->db->query("ALTER TABLE game_modes ADD COLUMN mode_type VARCHAR(40) NOT NULL DEFAULT 'standard'");
        }
    }

    public function down(): void
    {
        // Intentionally non-destructive: some of these fields may pre-exist in
        // installations upgraded from the legacy Arena League schema.
    }
}
