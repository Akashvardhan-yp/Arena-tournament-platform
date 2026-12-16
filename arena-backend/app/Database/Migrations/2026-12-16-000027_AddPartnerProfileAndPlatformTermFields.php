<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddPartnerProfileAndPlatformTermFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE player_profiles
            ADD COLUMN partner_status ENUM('none','pending','active','suspended') NOT NULL DEFAULT 'none' AFTER referral_earnings_paise,
            ADD COLUMN is_program_partner TINYINT(1) NOT NULL DEFAULT 0 AFTER partner_status");

        $this->db->query("UPDATE player_profiles p
            LEFT JOIN partner_program_applications a
              ON a.player_id=p.id
             AND a.id=(SELECT MAX(a2.id) FROM partner_program_applications a2 WHERE a2.player_id=p.id)
            SET p.partner_status=CASE
                WHEN a.status='approved' THEN 'active'
                WHEN a.status='suspended' THEN 'suspended'
                WHEN a.status='pending' THEN 'pending'
                ELSE 'none'
            END,
            p.is_program_partner=IF(a.status='approved',1,0)");

        $this->db->query("ALTER TABLE platform_terms
            ADD COLUMN created_by_user_id BIGINT UNSIGNED NULL AFTER is_active,
            ADD CONSTRAINT fk_platform_terms_creator
            FOREIGN KEY(created_by_user_id) REFERENCES users(id) ON DELETE SET NULL");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE platform_terms
            DROP FOREIGN KEY fk_platform_terms_creator,
            DROP COLUMN created_by_user_id");
        $this->db->query("ALTER TABLE player_profiles
            DROP COLUMN is_program_partner,
            DROP COLUMN partner_status");
    }
}
