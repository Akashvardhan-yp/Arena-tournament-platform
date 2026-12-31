<?php
namespace App\Database\Migrations;
use CodeIgniter\Database\Migration;
class CreateMatchesAndTournamentSchedules extends Migration
{
    public function up(): void
    {
        $sql=[
            "CREATE TABLE IF NOT EXISTS matches (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                tournament_id BIGINT UNSIGNED NOT NULL,
                round_number INT UNSIGNED NOT NULL DEFAULT 1,
                match_number INT UNSIGNED NOT NULL DEFAULT 1,
                player_a_id BIGINT UNSIGNED NULL,
                player_b_id BIGINT UNSIGNED NULL,
                player_a_score INT NULL,
                player_b_score INT NULL,
                winner_id BIGINT UNSIGNED NULL,
                status ENUM('pending','scheduled','live','completed','cancelled') NOT NULL DEFAULT 'pending',
                scheduled_at DATETIME NULL,
                room_id VARCHAR(100) NULL,
                room_password VARCHAR(100) NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_matches_tournament_round(tournament_id,round_number,match_number),
                KEY idx_matches_schedule(status,scheduled_at),
                CONSTRAINT fk_matches_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
                CONSTRAINT fk_match_player_a FOREIGN KEY(player_a_id) REFERENCES users(id) ON DELETE SET NULL,
                CONSTRAINT fk_match_player_b FOREIGN KEY(player_b_id) REFERENCES users(id) ON DELETE SET NULL,
                CONSTRAINT fk_match_winner FOREIGN KEY(winner_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS match_results (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                match_id BIGINT UNSIGNED NOT NULL,
                user_id BIGINT UNSIGNED NOT NULL,
                rank_position INT UNSIGNED NOT NULL,
                kills INT UNSIGNED NOT NULL DEFAULT 0,
                points BIGINT NOT NULL DEFAULT 0,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_match_result_player(match_id,user_id),
                KEY idx_match_results_rank(match_id,rank_position),
                CONSTRAINT fk_match_results_match FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
                CONSTRAINT fk_match_results_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS tournament_schedules (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                game_id BIGINT UNSIGNED NOT NULL,
                mode_id BIGINT UNSIGNED NULL,
                title_template VARCHAR(180) NOT NULL,
                daily_time TIME NOT NULL,
                max_participants INT UNSIGNED NOT NULL DEFAULT 0,
                entry_fee_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
                prize_pool_paise BIGINT UNSIGNED NOT NULL DEFAULT 0,
                rules TEXT NULL,
                banner_url VARCHAR(2048) NULL,
                is_featured TINYINT(1) NOT NULL DEFAULT 0,
                is_igl TINYINT(1) NOT NULL DEFAULT 0,
                reserve_all_slots TINYINT(1) NOT NULL DEFAULT 0,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_schedule_active_time(is_active,daily_time),
                CONSTRAINT fk_schedule_game FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE,
                CONSTRAINT fk_schedule_mode FOREIGN KEY(mode_id) REFERENCES game_modes(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS tournament_schedule_runs (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                schedule_id BIGINT UNSIGNED NOT NULL,
                run_date DATE NOT NULL,
                tournament_id BIGINT UNSIGNED NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_schedule_run_date(schedule_id,run_date),
                CONSTRAINT fk_schedule_run_schedule FOREIGN KEY(schedule_id) REFERENCES tournament_schedules(id) ON DELETE CASCADE,
                CONSTRAINT fk_schedule_run_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        ];
        foreach($sql as $statement) $this->db->query($statement);
    }
    public function down(): void
    {
        foreach(['tournament_schedule_runs','tournament_schedules','match_results','matches'] as $table) $this->db->query('DROP TABLE IF EXISTS '.$table);
    }
}
