<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;

class AddPartnerVideoLifecycle extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE partner_program_videos
            ADD COLUMN uploaded_by_role ENUM('admin','creator') NOT NULL DEFAULT 'creator' AFTER duration_seconds,
            ADD COLUMN expires_at DATETIME NULL AFTER uploaded_by_role,
            ADD KEY idx_partner_video_expiry(expires_at)");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE partner_program_videos DROP INDEX idx_partner_video_expiry, DROP COLUMN expires_at, DROP COLUMN uploaded_by_role");
    }
}
