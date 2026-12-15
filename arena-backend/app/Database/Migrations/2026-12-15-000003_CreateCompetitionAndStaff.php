<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class CreateCompetitionAndStaff extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE tournaments
            ADD COLUMN room_id VARCHAR(120) NULL,
            ADD COLUMN room_password VARCHAR(120) NULL,
            ADD COLUMN room_reveal_at DATETIME NULL,
            ADD COLUMN check_in_opens_at DATETIME NULL,
            ADD COLUMN check_in_closes_at DATETIME NULL");

        $this->db->query("ALTER TABLE tournament_registrations
            ADD COLUMN slot_count SMALLINT UNSIGNED NOT NULL DEFAULT 1,
            ADD COLUMN booked_by_user_id BIGINT UNSIGNED NULL,
            ADD COLUMN checked_in_at DATETIME NULL");

        $sql = [
            "CREATE TABLE IF NOT EXISTS tournament_registration_slots (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                tournament_id BIGINT UNSIGNED NOT NULL,
                registration_id BIGINT UNSIGNED NOT NULL,
                slot_number INT UNSIGNED NOT NULL,
                in_game_name VARCHAR(40) NOT NULL,
                team_index SMALLINT UNSIGNED NULL,
                team_slot VARCHAR(8) NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_tournament_slot(tournament_id,slot_number),
                UNIQUE KEY uq_registration_slot(registration_id,slot_number),
                KEY idx_registration_slots_registration(registration_id),
                CONSTRAINT fk_reg_slot_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
                CONSTRAINT fk_reg_slot_registration FOREIGN KEY(registration_id) REFERENCES tournament_registrations(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS tournament_slot_locks (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                tournament_id BIGINT UNSIGNED NOT NULL,
                slot_number INT UNSIGNED NOT NULL,
                locked_by_user_id BIGINT UNSIGNED NOT NULL,
                expires_at DATETIME NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_tournament_slot_lock(tournament_id,slot_number),
                KEY idx_slot_lock_expiry(expires_at),
                CONSTRAINT fk_slot_lock_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
                CONSTRAINT fk_slot_lock_user FOREIGN KEY(locked_by_user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS matches (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                tournament_id BIGINT UNSIGNED NOT NULL,
                round_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                match_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
                player_a_id BIGINT UNSIGNED NULL,
                player_b_id BIGINT UNSIGNED NULL,
                scheduled_at DATETIME NULL,
                room_id VARCHAR(120) NULL,
                room_password VARCHAR(120) NULL,
                player_a_score INT NULL,
                player_b_score INT NULL,
                winner_id BIGINT UNSIGNED NULL,
                status ENUM('pending','scheduled','live','completed','cancelled') NOT NULL DEFAULT 'pending',
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_tournament_match(tournament_id,round_number,match_number),
                KEY idx_matches_tournament_status(tournament_id,status,scheduled_at),
                CONSTRAINT fk_match_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE,
                CONSTRAINT fk_match_player_a FOREIGN KEY(player_a_id) REFERENCES users(id) ON DELETE SET NULL,
                CONSTRAINT fk_match_player_b FOREIGN KEY(player_b_id) REFERENCES users(id) ON DELETE SET NULL,
                CONSTRAINT fk_match_winner FOREIGN KEY(winner_id) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS match_results (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                match_id BIGINT UNSIGNED NOT NULL,
                user_id BIGINT UNSIGNED NOT NULL,
                rank_position SMALLINT UNSIGNED NOT NULL,
                kills SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                points INT NOT NULL DEFAULT 0,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_match_result_user(match_id,user_id),
                KEY idx_match_result_rank(match_id,rank_position),
                CONSTRAINT fk_match_result_match FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
                CONSTRAINT fk_match_result_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS tournament_schedules (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                game_id BIGINT UNSIGNED NOT NULL,
                mode_id BIGINT UNSIGNED NULL,
                title_template VARCHAR(180) NOT NULL,
                daily_time TIME NOT NULL,
                max_participants INT UNSIGNED NOT NULL,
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
                CONSTRAINT fk_schedule_game FOREIGN KEY(game_id) REFERENCES games(id),
                CONSTRAINT fk_schedule_mode FOREIGN KEY(mode_id) REFERENCES game_modes(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS tournament_schedule_runs (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                schedule_id BIGINT UNSIGNED NOT NULL,
                run_date DATE NOT NULL,
                tournament_id BIGINT UNSIGNED NOT NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_schedule_run_date(schedule_id,run_date),
                UNIQUE KEY uq_schedule_run_tournament(tournament_id),
                CONSTRAINT fk_schedule_run_schedule FOREIGN KEY(schedule_id) REFERENCES tournament_schedules(id) ON DELETE CASCADE,
                CONSTRAINT fk_schedule_run_tournament FOREIGN KEY(tournament_id) REFERENCES tournaments(id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS staff_members (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT UNSIGNED NOT NULL,
                status ENUM('active','suspended') NOT NULL DEFAULT 'active',
                invited_by BIGINT UNSIGNED NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_staff_user(user_id),
                KEY idx_staff_status(status),
                CONSTRAINT fk_staff_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
                CONSTRAINT fk_staff_inviter FOREIGN KEY(invited_by) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS staff_permissions (
                id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                staff_user_id BIGINT UNSIGNED NOT NULL,
                permission_key VARCHAR(80) NOT NULL,
                granted_by BIGINT UNSIGNED NULL,
                created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_staff_permission(staff_user_id,permission_key),
                CONSTRAINT fk_staff_permission_user FOREIGN KEY(staff_user_id) REFERENCES users(id) ON DELETE CASCADE,
                CONSTRAINT fk_staff_permission_granter FOREIGN KEY(granted_by) REFERENCES users(id) ON DELETE SET NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        ];

        foreach ($sql as $statement) {
            $this->db->query($statement);
        }
    }

    public function down(): void
    {
        foreach (['staff_permissions','staff_members','tournament_schedule_runs','tournament_schedules','match_results','matches','tournament_slot_locks','tournament_registration_slots'] as $table) {
            $this->db->query('DROP TABLE IF EXISTS ' . $table);
        }
        $this->db->query('ALTER TABLE tournament_registrations DROP COLUMN checked_in_at, DROP COLUMN booked_by_user_id, DROP COLUMN slot_count');
        $this->db->query('ALTER TABLE tournaments DROP COLUMN check_in_closes_at, DROP COLUMN check_in_opens_at, DROP COLUMN room_reveal_at, DROP COLUMN room_password, DROP COLUMN room_id');
    }
}
