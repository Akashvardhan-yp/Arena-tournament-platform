<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;

class CreateTournamentSlotBooking extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations
            ADD COLUMN slot_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
            ADD COLUMN booked_by_user_id BIGINT UNSIGNED NULL,
            ADD KEY idx_registration_tournament_status (tournament_id,status)");
        $this->db->query("CREATE TABLE IF NOT EXISTS tournament_registration_slots (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            tournament_id BIGINT UNSIGNED NOT NULL,
            registration_id BIGINT UNSIGNED NOT NULL,
            slot_number INT UNSIGNED NOT NULL,
            in_game_name VARCHAR(40) NOT NULL,
            team_index INT UNSIGNED NULL,
            team_slot VARCHAR(8) NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_tournament_slot (tournament_id,slot_number),
            UNIQUE KEY uq_registration_slot (registration_id,slot_number),
            KEY idx_registration_slots_entry (registration_id),
            CONSTRAINT fk_slot_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
            CONSTRAINT fk_slot_registration FOREIGN KEY(registration_id) REFERENCES tournament_registrations(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS tournament_slot_locks (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            tournament_id BIGINT UNSIGNED NOT NULL,
            slot_number INT UNSIGNED NOT NULL,
            locked_by_user_id BIGINT UNSIGNED NOT NULL,
            expires_at DATETIME NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_slot_lock (tournament_id,slot_number),
            KEY idx_slot_lock_expiry (expires_at),
            CONSTRAINT fk_slot_lock_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
            CONSTRAINT fk_slot_lock_user FOREIGN KEY(locked_by_user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    public function down(): void
    {
        $this->db->query('DROP TABLE IF EXISTS tournament_slot_locks');
        $this->db->query('DROP TABLE IF EXISTS tournament_registration_slots');
        $this->db->query('ALTER TABLE tournament_registrations DROP COLUMN booked_by_user_id, DROP COLUMN slot_count, DROP INDEX idx_registration_tournament_status');
    }
}
