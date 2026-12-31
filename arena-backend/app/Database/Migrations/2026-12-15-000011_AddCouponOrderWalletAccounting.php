<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class AddCouponOrderWalletAccounting extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE coupon_orders ADD COLUMN wallet_deposit_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN wallet_winnings_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN refunded_at DATETIME NULL");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE coupon_orders DROP COLUMN refunded_at, DROP COLUMN wallet_winnings_paise, DROP COLUMN wallet_deposit_paise");
    }
}
