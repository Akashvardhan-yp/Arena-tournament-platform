<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class CreateStaffPermissions extends Migration
{
    public function up(): void
    {
        $this->db->query("CREATE TABLE IF NOT EXISTS staff_members (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            status ENUM('active','suspended') NOT NULL DEFAULT 'active',
            invited_by BIGINT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_staff_user(user_id),
            CONSTRAINT fk_staff_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_staff_inviter FOREIGN KEY(invited_by) REFERENCES users(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS staff_permissions (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            staff_user_id BIGINT UNSIGNED NOT NULL,
            permission_key VARCHAR(80) NOT NULL,
            granted_by BIGINT UNSIGNED NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_staff_permission(staff_user_id,permission_key),
            KEY idx_staff_permission_key(permission_key),
            CONSTRAINT fk_staff_permission_user FOREIGN KEY(staff_user_id) REFERENCES staff_members(user_id) ON DELETE CASCADE,
            CONSTRAINT fk_staff_permission_granter FOREIGN KEY(granted_by) REFERENCES users(id) ON DELETE RESTRICT
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }
    public function down(): void
    {
        $this->db->query('DROP TABLE IF EXISTS staff_permissions');
        $this->db->query('DROP TABLE IF EXISTS staff_members');
    }
}
