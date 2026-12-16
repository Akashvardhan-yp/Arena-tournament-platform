<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class AddTournamentRoomAndCheckInFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournaments
            ADD COLUMN room_id VARCHAR(100) NULL,
            ADD COLUMN room_password VARCHAR(100) NULL,
            ADD COLUMN room_reveal_at DATETIME NULL,
            ADD COLUMN check_in_opens_at DATETIME NULL,
            ADD COLUMN check_in_closes_at DATETIME NULL");
        $this->db->query("ALTER TABLE tournament_registrations
            ADD COLUMN checked_in_at DATETIME NULL,
            ADD COLUMN check_in_code_hash CHAR(64) NULL");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations DROP COLUMN check_in_code_hash, DROP COLUMN checked_in_at");
        $this->db->query("ALTER TABLE tournaments DROP COLUMN check_in_closes_at, DROP COLUMN check_in_opens_at, DROP COLUMN room_reveal_at, DROP COLUMN room_password, DROP COLUMN room_id");
    }
}
