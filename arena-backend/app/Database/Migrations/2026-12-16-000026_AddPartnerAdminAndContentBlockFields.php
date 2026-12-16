<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddPartnerAdminAndContentBlockFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE partners
            ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER description,
            ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER status,
            ADD KEY idx_partner_active_sort(is_active,sort_order)");
        $this->db->query("UPDATE partners SET is_active=IF(status='active',1,0)");
        $this->db->query("ALTER TABLE tournaments
            ADD COLUMN is_sunday_special TINYINT(1) NOT NULL DEFAULT 0 AFTER is_igl,
            ADD COLUMN arena_pass_eligible TINYINT(1) NOT NULL DEFAULT 0 AFTER is_sunday_special,
            ADD COLUMN arena_pass_early_access TINYINT(1) NOT NULL DEFAULT 0 AFTER arena_pass_eligible");
        $this->db->query("CREATE TABLE IF NOT EXISTS content_blocks (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            block_key VARCHAR(100) NOT NULL,
            title VARCHAR(255) NULL,
            subtitle TEXT NULL,
            image_url VARCHAR(2048) NULL,
            link_url VARCHAR(2048) NULL,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            sort_order INT NOT NULL DEFAULT 0,
            updated_by BIGINT UNSIGNED NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_content_block_key(block_key),
            CONSTRAINT fk_content_block_updated_by FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    public function down(): void
    {
        $this->db->query("DROP TABLE IF EXISTS content_blocks");
        $this->db->query("ALTER TABLE tournaments
            DROP COLUMN arena_pass_early_access,
            DROP COLUMN arena_pass_eligible,
            DROP COLUMN is_sunday_special");
        $this->db->query("ALTER TABLE partners
            DROP INDEX idx_partner_active_sort,
            DROP COLUMN is_active,
            DROP COLUMN sort_order");
    }
}
