<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateIdentityVerification extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE users ADD COLUMN google_sub VARCHAR(191) NULL, ADD UNIQUE KEY uq_users_google_sub(google_sub)");
        $this->db->query("CREATE TABLE IF NOT EXISTS email_verification_tokens (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            token_hash CHAR(64) NOT NULL,
            expires_at DATETIME NOT NULL,
            consumed_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_email_verification_hash(token_hash),
            KEY idx_email_verification_user(user_id,consumed_at),
            KEY idx_email_verification_expiry(expires_at),
            CONSTRAINT fk_email_verification_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $this->db->query("CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NOT NULL,
            token_hash CHAR(64) NOT NULL,
            expires_at DATETIME NOT NULL,
            consumed_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_password_reset_hash(token_hash),
            KEY idx_password_reset_user(user_id,consumed_at),
            KEY idx_password_reset_expiry(expires_at),
            CONSTRAINT fk_password_reset_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    }

    public function down(): void
    {
        $this->db->query('DROP TABLE IF EXISTS password_reset_tokens');
        $this->db->query('DROP TABLE IF EXISTS email_verification_tokens');
        $this->db->query('ALTER TABLE users DROP INDEX uq_users_google_sub, DROP COLUMN google_sub');
    }
}
