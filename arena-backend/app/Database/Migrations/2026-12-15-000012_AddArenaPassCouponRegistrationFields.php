<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class AddArenaPassCouponRegistrationFields extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations ADD COLUMN entry_original_fee_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN entry_discount_paise BIGINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN pass_coupon_id BIGINT UNSIGNED NULL, ADD CONSTRAINT fk_registration_pass_coupon FOREIGN KEY(pass_coupon_id) REFERENCES pass_coupons(id) ON DELETE SET NULL");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE tournament_registrations DROP FOREIGN KEY fk_registration_pass_coupon, DROP COLUMN pass_coupon_id, DROP COLUMN entry_discount_paise, DROP COLUMN entry_original_fee_paise");
    }
}
