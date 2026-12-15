<?php
namespace App\Database\Seeds;
use CodeIgniter\Database\Seeder;

class SmokeTestSeeder extends Seeder
{
    public function run(): void
    {
        $db=db_connect();
        if($db->table('games')->where('slug','ci-smoke-test')->countAllResults()>0) return;
        $db->table('games')->insert(['name'=>'CI Smoke Test Game','slug'=>'ci-smoke-test','is_active'=>1]);
        $gameId=(int)$db->insertID();
        $db->table('game_modes')->insert(['game_id'=>$gameId,'name'=>'Duo','team_size'=>2,'is_active'=>1]);
        $modeId=(int)$db->insertID();
        $db->table('tournaments')->insert([
            'game_id'=>$gameId,'mode_id'=>$modeId,'title'=>'CI Smoke Test Tournament',
            'status'=>'registration_open','entry_fee_paise'=>0,'max_participants'=>4,
            'start_time'=>date('Y-m-d H:i:s',time()+3600),'room_id'=>'PRIVATE-ROOM','room_password'=>'PRIVATE-PASS',
            'room_reveal_at'=>date('Y-m-d H:i:s',time()+1800),
        ]);
        $db->table('tournaments')->insert([
            'game_id'=>$gameId,'mode_id'=>$modeId,'title'=>'CI Paid Gate Smoke Test Tournament',
            'status'=>'registration_open','entry_fee_paise'=>1000,'max_participants'=>4,
            'start_time'=>date('Y-m-d H:i:s',time()+7200),
        ]);
    }
}
