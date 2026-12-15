<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;

class CreateWalletRequestsAndPaymentSettings extends Migration
{
    public function up(): void
    {
        $sql = [
            "CREATE TABLE IF NOT EXISTS deposit_requests (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT UNSIGNED NOT NULL,
                amount_paise BIGINT UNSIGNED NOT NULL,
                fee_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
                net_amount_paise BIGINT UNSIGNED NOT NULL,
                method ENUM('manual_upi','gateway','manual_cash') NOT NULL,
                status ENUM('pending','approved','rejected','expired') NOT NULL DEFAULT 'pending',
                payer_upi_id VARCHAR(191) NULL,
                utr_number VARCHAR(80) NULL,
                proof_url VARCHAR(2048) NULL,
                gateway_provider VARCHAR(40) NULL,
                gateway_order_id VARCHAR(191) NULL,
                gateway_txn_id VARCHAR(191) NULL,
                reviewed_by BIGINT UNSIGNED NULL,
                reviewed_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_deposit_utr (utr_number),
                UNIQUE KEY uq_deposit_gateway_order (gateway_order_id),
                KEY idx_deposit_user_status (user_id,status,created_at),
                CONSTRAINT fk_deposit_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT,
                CONSTRAINT fk_deposit_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS withdrawal_requests (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT UNSIGNED NOT NULL,
                amount_paise BIGINT UNSIGNED NOT NULL,
                fee_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
                net_amount_paise BIGINT UNSIGNED NOT NULL,
                payout_method ENUM('upi','redeem_code') NOT NULL DEFAULT 'upi',
                upi_id VARCHAR(191) NULL,
                player_name VARCHAR(100) NOT NULL,
                email VARCHAR(191) NOT NULL,
                redeem_code VARCHAR(64) NULL,
                status ENUM('pending','approved','rejected','cancelled','paid') NOT NULL DEFAULT 'pending',
                cancellable_until DATETIME NULL,
                reviewed_by BIGINT UNSIGNED NULL,
                reviewed_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_withdrawal_user_status (user_id,status,created_at),
                KEY idx_withdrawal_status_created (status,created_at),
                CONSTRAINT fk_withdrawal_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE RESTRICT,
                CONSTRAINT fk_withdrawal_reviewer FOREIGN KEY(reviewed_by) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS payment_gateway_settings (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                provider VARCHAR(40) NOT NULL,
                gateway_name VARCHAR(100) NOT NULL,
                mode ENUM('test','live') NOT NULL DEFAULT 'test',
                is_active TINYINT(1) NOT NULL DEFAULT 0,
                is_primary TINYINT(1) NOT NULL DEFAULT 0,
                supports_deposits TINYINT(1) NOT NULL DEFAULT 1,
                supports_payouts TINYINT(1) NOT NULL DEFAULT 0,
                upi_id VARCHAR(191) NULL,
                qr_image_url VARCHAR(2048) NULL,
                api_key_encrypted TEXT NULL,
                api_secret_encrypted TEXT NULL,
                extra_config JSON NULL,
                usage_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
                last_used_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_gateway_active_primary (is_active,is_primary),
                KEY idx_gateway_provider (provider)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS payment_webhook_events (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                provider VARCHAR(40) NOT NULL,
                event_key VARCHAR(191) NOT NULL,
                order_reference VARCHAR(191) NULL,
                payload_hash CHAR(64) NOT NULL,
                processing_status ENUM('received','verified','ignored','failed') NOT NULL DEFAULT 'received',
                processed_at DATETIME NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_webhook_provider_event (provider,event_key),
                KEY idx_webhook_order (order_reference)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        ];
        foreach ($sql as $statement) $this->db->query($statement);
    }

    public function down(): void
    {
        foreach (['payment_webhook_events','payment_gateway_settings','withdrawal_requests','deposit_requests'] as $table) {
            $this->db->query('DROP TABLE IF EXISTS '.$table);
        }
    }
}
