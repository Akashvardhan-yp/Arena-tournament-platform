<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddPartnerVideoRemovalAudit extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE partner_program_videos
            MODIFY COLUMN status VARCHAR(32) NOT NULL DEFAULT 'pending',
            ADD COLUMN removed_by BIGINT UNSIGNED NULL AFTER reviewed_at,
            ADD COLUMN removed_reason VARCHAR(2000) NULL AFTER removed_by,
            ADD COLUMN removed_at DATETIME NULL AFTER removed_reason,
            ADD CONSTRAINT fk_partner_video_removed_by
            FOREIGN KEY(removed_by) REFERENCES users(id) ON DELETE SET NULL");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE partner_program_videos
            DROP FOREIGN KEY fk_partner_video_removed_by,
            DROP COLUMN removed_at,
            DROP COLUMN removed_reason,
            DROP COLUMN removed_by");
    }
}
