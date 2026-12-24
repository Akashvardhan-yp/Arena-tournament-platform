<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddTournamentCoinEntryAccounting extends Migration
{
    public function up(): void
    {
        if (!$this->db->fieldExists('entry_coins_spent', 'tournament_registrations')) {
            $this->db->query("ALTER TABLE tournament_registrations
                ADD COLUMN entry_coins_spent INT UNSIGNED NOT NULL DEFAULT 0");
        }
    }

    public function down(): void
    {
        // Keep the accounting column on rollback so existing registration
        // records and coin refund history remain readable.
    }
}
