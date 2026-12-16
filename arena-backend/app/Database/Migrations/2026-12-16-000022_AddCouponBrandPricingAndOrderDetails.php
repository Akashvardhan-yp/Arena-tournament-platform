<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddCouponBrandPricingAndOrderDetails extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE coupon_brands
            ADD COLUMN discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER logo_url,
            ADD COLUMN coins_per_ten_rupees INT UNSIGNED NOT NULL DEFAULT 0 AFTER discount_percent,
            ADD COLUMN min_amount DECIMAL(12,2) NOT NULL DEFAULT 10 AFTER coins_per_ten_rupees,
            ADD COLUMN max_amount DECIMAL(12,2) NOT NULL DEFAULT 5000 AFTER min_amount,
            ADD COLUMN in_stock TINYINT(1) NOT NULL DEFAULT 1 AFTER max_amount,
            ADD COLUMN sort_order INT NOT NULL DEFAULT 0 AFTER in_stock,
            ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP");
        $this->db->query("ALTER TABLE coupon_orders
            ADD COLUMN face_amount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER amount_paise,
            ADD COLUMN discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER face_amount_paise,
            ADD COLUMN payment_method VARCHAR(30) NOT NULL DEFAULT 'wallet' AFTER discount_percent,
            ADD COLUMN coins_spent INT UNSIGNED NOT NULL DEFAULT 0 AFTER payment_method,
            ADD COLUMN cash_spent_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER coins_spent,
            ADD COLUMN delivery_email VARCHAR(254) NULL AFTER cash_spent_paise,
            ADD COLUMN client_ref VARCHAR(120) NULL AFTER delivery_email,
            ADD COLUMN wallet_deposit_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER client_ref,
            ADD COLUMN wallet_winnings_paise BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER wallet_deposit_paise,
            ADD UNIQUE KEY uq_coupon_order_client_ref(client_ref)");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE coupon_orders
            DROP INDEX uq_coupon_order_client_ref,
            DROP COLUMN wallet_winnings_paise,
            DROP COLUMN wallet_deposit_paise,
            DROP COLUMN client_ref,
            DROP COLUMN delivery_email,
            DROP COLUMN cash_spent_paise,
            DROP COLUMN coins_spent,
            DROP COLUMN payment_method,
            DROP COLUMN discount_percent,
            DROP COLUMN face_amount_paise");
        $this->db->query("ALTER TABLE coupon_brands
            DROP COLUMN updated_at,
            DROP COLUMN sort_order,
            DROP COLUMN in_stock,
            DROP COLUMN max_amount,
            DROP COLUMN min_amount,
            DROP COLUMN coins_per_ten_rupees,
            DROP COLUMN discount_percent");
    }
}
