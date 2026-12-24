<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class ExpandArenaPassPlanAdministration extends Migration
{
    public function up(): void
    {
        $planColumns = [
            'tier_key' => "ADD COLUMN tier_key VARCHAR(32) NOT NULL DEFAULT 'normal'",
            'badge_label' => "ADD COLUMN badge_label VARCHAR(80) NOT NULL DEFAULT ''",
            'badge_style' => "ADD COLUMN badge_style VARCHAR(80) NOT NULL DEFAULT 'gradient-violet-blue'",
            'is_most_popular' => "ADD COLUMN is_most_popular TINYINT(1) NOT NULL DEFAULT 0",
            'is_free_tier' => "ADD COLUMN is_free_tier TINYINT(1) NOT NULL DEFAULT 0",
            'has_exclusive_tournaments' => "ADD COLUMN has_exclusive_tournaments TINYINT(1) NOT NULL DEFAULT 0",
            'has_leaderboard' => "ADD COLUMN has_leaderboard TINYINT(1) NOT NULL DEFAULT 0",
            'has_partner_deals' => "ADD COLUMN has_partner_deals TINYINT(1) NOT NULL DEFAULT 0",
            'has_priority_notifications' => "ADD COLUMN has_priority_notifications TINYINT(1) NOT NULL DEFAULT 0",
            'has_profile_customization' => "ADD COLUMN has_profile_customization TINYINT(1) NOT NULL DEFAULT 0",
            'daily_withdrawal_cap_paise' => "ADD COLUMN daily_withdrawal_cap_paise BIGINT UNSIGNED NOT NULL DEFAULT 0",
            'daily_withdrawal_request_cap' => "ADD COLUMN daily_withdrawal_request_cap INT UNSIGNED NOT NULL DEFAULT 0",
            'sunday_special_join_cap' => "ADD COLUMN sunday_special_join_cap INT UNSIGNED NOT NULL DEFAULT 0",
        ];
        foreach ($planColumns as $name => $definition) {
            if (!$this->db->fieldExists($name, 'arena_pass_plans')) {
                $this->db->query('ALTER TABLE arena_pass_plans '.$definition);
            }
        }
        $durationColumns = [
            'duration_key' => "ADD COLUMN duration_key VARCHAR(32) NOT NULL DEFAULT 'monthly'",
            'discount_percent' => "ADD COLUMN discount_percent DECIMAL(5,2) NOT NULL DEFAULT 0",
            'sort_order' => "ADD COLUMN sort_order INT NOT NULL DEFAULT 0",
            'badge_label' => "ADD COLUMN badge_label VARCHAR(80) NULL",
        ];
        foreach ($durationColumns as $name => $definition) {
            if (!$this->db->fieldExists($name, 'arena_pass_plan_durations')) {
                $this->db->query('ALTER TABLE arena_pass_plan_durations '.$definition);
            }
        }
        $this->db->query("UPDATE arena_pass_plans SET tier_key=CASE WHEN LOWER(name) LIKE '%elite%' THEN 'elite' WHEN LOWER(name) LIKE '%pro%' THEN 'pro' WHEN LOWER(name) LIKE '%pass%' THEN 'pass' ELSE 'normal' END WHERE tier_key='normal'");
        $this->db->query("UPDATE arena_pass_plan_durations SET
            duration_key=CASE duration_months WHEN 1 THEN 'monthly' WHEN 3 THEN '3_months' WHEN 6 THEN '6_months' WHEN 12 THEN 'yearly' ELSE CONCAT(duration_months,'_months') END,
            sort_order=CASE duration_months WHEN 1 THEN 1 WHEN 3 THEN 2 WHEN 6 THEN 3 WHEN 12 THEN 4 ELSE duration_months+10 END
            WHERE duration_key='monthly' AND sort_order=0");
    }

    public function down(): void
    {
        // Preserve plan metadata and duration keys so existing subscriptions remain readable.
    }
}
