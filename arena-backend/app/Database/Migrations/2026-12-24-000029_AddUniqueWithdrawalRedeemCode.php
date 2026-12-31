<?php
namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AddUniqueWithdrawalRedeemCode extends Migration
{
    public function up(): void
    {
        $this->db->query("ALTER TABLE withdrawal_requests
            ADD UNIQUE KEY uq_withdrawal_redeem_code (redeem_code)");
    }

    public function down(): void
    {
        $this->db->query("ALTER TABLE withdrawal_requests
            DROP INDEX uq_withdrawal_redeem_code");
    }
}
