<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddTournamentCoinEntryAccounting extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations
            ADD COLUMN entry_coins_spent INT UNSIGNED NOT NULL DEFAULT 0 AFTER entry_bonus_paise");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations DROP COLUMN entry_coins_spent");
    }
}
