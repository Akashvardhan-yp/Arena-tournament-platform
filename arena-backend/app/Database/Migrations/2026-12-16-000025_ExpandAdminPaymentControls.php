<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class ExpandAdminPaymentControls extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE payment_gateway_settings
            ADD COLUMN is_primary_payout TINYINT(1) NOT NULL DEFAULT 0 AFTER is_primary,
            ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER last_used_at,
            ADD KEY idx_gateway_payout_primary(is_active,is_primary_payout),
            ADD CONSTRAINT fk_gateway_updated_by FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE SET NULL");
        $this->db->query("ALTER TABLE upi_payment_settings
            ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER is_primary,
            ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER sort_order,
            ADD CONSTRAINT fk_upi_updated_by FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE SET NULL");
        $this->db->query("ALTER TABLE upi_rotation_settings
            ADD COLUMN rotate_usage TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active,
            ADD COLUMN updated_by BIGINT UNSIGNED NULL AFTER rotate_usage,
            ADD CONSTRAINT fk_upi_rotation_updated_by FOREIGN KEY(updated_by) REFERENCES users(id) ON DELETE SET NULL");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE upi_rotation_settings
            DROP FOREIGN KEY fk_upi_rotation_updated_by,DROP COLUMN updated_by,DROP COLUMN rotate_usage");
        $this->db->query("ALTER TABLE upi_payment_settings
            DROP FOREIGN KEY fk_upi_updated_by,DROP COLUMN updated_by,DROP COLUMN sort_order");
        $this->db->query("ALTER TABLE payment_gateway_settings
            DROP FOREIGN KEY fk_gateway_updated_by,DROP INDEX idx_gateway_payout_primary,DROP COLUMN updated_by,DROP COLUMN is_primary_payout");
    }
}
