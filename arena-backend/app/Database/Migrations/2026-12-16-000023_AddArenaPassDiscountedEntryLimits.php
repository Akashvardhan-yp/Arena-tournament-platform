<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddArenaPassDiscountedEntryLimits extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE arena_pass_plans
            ADD COLUMN discounted_entries_per_month INT UNSIGNED NOT NULL DEFAULT 0 AFTER discount_cap_paise");
        $this->db->query("ALTER TABLE arena_pass_discounted_entries
            ADD COLUMN player_id BIGINT UNSIGNED NULL AFTER registration_id,
            ADD COLUMN subscription_id BIGINT UNSIGNED NULL AFTER player_id,
            ADD COLUMN tournament_id BIGINT UNSIGNED NULL AFTER subscription_id,
            ADD COLUMN used_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER discount_paise,
            ADD KEY idx_pass_discount_month(subscription_id,used_at),
            ADD KEY idx_pass_discount_player(player_id,used_at),
            ADD CONSTRAINT fk_pass_discount_player FOREIGN KEY(player_id) REFERENCES player_profiles(id) ON DELETE CASCADE,
            ADD CONSTRAINT fk_pass_discount_subscription FOREIGN KEY(subscription_id) REFERENCES arena_pass_subscriptions(id) ON DELETE SET NULL,
            ADD CONSTRAINT fk_pass_discount_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE");
        $this->db->query("UPDATE arena_pass_discounted_entries e
            JOIN tournament_registrations r ON r.id=e.registration_id
            JOIN player_profiles p ON p.user_id=r.user_id
            SET e.player_id=p.id,e.tournament_id=r.tournament_id,e.used_at=COALESCE(e.used_at,e.created_at)");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE arena_pass_discounted_entries
            DROP FOREIGN KEY fk_pass_discount_tournament,
            DROP FOREIGN KEY fk_pass_discount_subscription,
            DROP FOREIGN KEY fk_pass_discount_player,
            DROP INDEX idx_pass_discount_player,
            DROP INDEX idx_pass_discount_month,
            DROP COLUMN used_at,
            DROP COLUMN tournament_id,
            DROP COLUMN subscription_id,
            DROP COLUMN player_id");
        $this->db->query("ALTER TABLE arena_pass_plans DROP COLUMN discounted_entries_per_month");
    }
}
