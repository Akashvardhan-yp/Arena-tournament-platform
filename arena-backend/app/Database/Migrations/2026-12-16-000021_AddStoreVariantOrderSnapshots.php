<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddStoreVariantOrderSnapshots extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE store_order_items
            ADD COLUMN variant_id BIGINT UNSIGNED NULL AFTER product_id,
            ADD COLUMN variant_name VARCHAR(120) NULL AFTER variant_id,
            ADD COLUMN variant_options JSON NULL AFTER variant_name,
            ADD KEY idx_store_order_variant(variant_id),
            ADD CONSTRAINT fk_store_order_variant FOREIGN KEY(variant_id) REFERENCES store_product_variants(id) ON DELETE SET NULL");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE store_order_items
            DROP FOREIGN KEY fk_store_order_variant,
            DROP INDEX idx_store_order_variant,
            DROP COLUMN variant_options,
            DROP COLUMN variant_name,
            DROP COLUMN variant_id");
    }
}
