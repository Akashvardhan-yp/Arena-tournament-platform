<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class CreateTournamentReservedSlots extends Migration
{
    public function up(): void
    {
        $this->db->query("CREATE TABLE IF NOT EXISTS tournament_reserved_slots (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            tournament_id BIGINT UNSIGNED NOT NULL,
            slot_number INT UNSIGNED NOT NULL,
            reserved_by_user_id BIGINT UNSIGNED NOT NULL,
            team_index INT UNSIGNED NULL,
            team_slot VARCHAR(8) NULL,
            reason VARCHAR(255) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_reserved_tournament_slot(tournament_id,slot_number),
            CONSTRAINT fk_reserved_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
            CONSTRAINT fk_reserved_user FOREIGN KEY(reserved_by_user_id) REFERENCES users(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
    public function down(): void { $this->db->query('DROP TABLE IF EXISTS tournament_reserved_slots'); }
}
