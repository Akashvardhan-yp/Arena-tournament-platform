<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class CompleteWebsiteContentFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE site_settings ADD COLUMN comparison_enabled TINYINT(1) NOT NULL DEFAULT 1");
        $this->db->query("ALTER TABLE tournament_categories ADD COLUMN schedule_text VARCHAR(255) NULL, ADD COLUMN prize_pool VARCHAR(80) NULL, ADD COLUMN entry_fee VARCHAR(80) NULL, ADD COLUMN fair_play_badge VARCHAR(120) NULL, ADD COLUMN icon VARCHAR(80) NULL");
        $this->db->query("ALTER TABLE partner_program ADD COLUMN headline VARCHAR(180) NULL, ADD COLUMN cta_label VARCHAR(80) NULL, ADD COLUMN cta_url VARCHAR(2048) NULL");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE partner_program DROP COLUMN cta_url, DROP COLUMN cta_label, DROP COLUMN headline");
        $this->db->query("ALTER TABLE tournament_categories DROP COLUMN icon, DROP COLUMN fair_play_badge, DROP COLUMN entry_fee, DROP COLUMN prize_pool, DROP COLUMN schedule_text");
        $this->db->query("ALTER TABLE site_settings DROP COLUMN comparison_enabled");
    }
}
