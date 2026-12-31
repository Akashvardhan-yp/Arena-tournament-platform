<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class ExpandFeaturedTournamentCms extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE featured_tournament ADD COLUMN title VARCHAR(180) NULL, ADD COLUMN game_name VARCHAR(120) NULL, ADD COLUMN prize_pool VARCHAR(80) NULL, ADD COLUMN entry_fee VARCHAR(80) NULL, ADD COLUMN players_joined INT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN players_capacity INT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN starts_at VARCHAR(120) NULL, ADD COLUMN is_live TINYINT(1) NOT NULL DEFAULT 0");
    }
    public function down(): void
    {
        $this->db->query("ALTER TABLE featured_tournament DROP COLUMN is_live, DROP COLUMN starts_at, DROP COLUMN players_capacity, DROP COLUMN players_joined, DROP COLUMN entry_fee, DROP COLUMN prize_pool, DROP COLUMN game_name, DROP COLUMN title");
    }
}
