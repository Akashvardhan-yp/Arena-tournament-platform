<?php
namespace App\\Database\\Migrations;

use CodeIgniter\\Database\\Migration;

class AddAdminPlayerPaginationIndex extends Migration
{
    public function up(): void
    {
        $this->db->query('ALTER TABLE users ADD INDEX idx_users_role_created (role, created_at, id)');
    }

    public function down(): void
    {
        $this->db->query('ALTER TABLE users DROP INDEX idx_users_role_created');
    }
}
