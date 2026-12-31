<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddPendingWalletTransfers extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE wallet_transfers
            MODIFY COLUMN status ENUM('pending','completed','cancelled','reversed','failed') NOT NULL DEFAULT 'pending',
            ADD COLUMN fee_deposit_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER winnings_amount_paise,
            ADD COLUMN fee_winnings_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER fee_deposit_paise,
            ADD COLUMN cancellable_until DATETIME NULL AFTER note,
            ADD COLUMN completed_at DATETIME NULL AFTER cancellable_until,
            ADD COLUMN cancelled_at DATETIME NULL AFTER completed_at,
            ADD KEY idx_wallet_transfer_due(status,cancellable_until)");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE wallet_transfers
            DROP INDEX idx_wallet_transfer_due,
            DROP COLUMN cancelled_at,
            DROP COLUMN completed_at,
            DROP COLUMN cancellable_until,
            DROP COLUMN fee_winnings_paise,
            DROP COLUMN fee_deposit_paise,
            MODIFY COLUMN status ENUM('completed','reversed','failed') NOT NULL DEFAULT 'completed'");
    }
}
