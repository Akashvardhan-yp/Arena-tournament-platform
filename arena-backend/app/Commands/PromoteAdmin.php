<?php
namespace App\\Commands;

use CodeIgniter\\CLI\\BaseCommand;
use CodeIgniter\\CLI\\CLI;

class PromoteAdmin extends BaseCommand
{
    protected $group='Arena League';
    protected $name='arena:promote-admin';
    protected $description='Promote the verified, configured Arena League owner account to administrator.';
    protected $usage='arena:promote-admin email@example.com';
    protected $arguments=['email'=>'Email address matching ARENA_OWNER_EMAIL'];

    public function run(array $params)
    {
        $email=strtolower(trim((string)($params[0]??'')));
        $owner=strtolower(trim((string)getenv('ARENA_OWNER_EMAIL')));
        if($owner==='' || !filter_var($owner,FILTER_VALIDATE_EMAIL)) {
            CLI::error('ARENA_OWNER_EMAIL must be configured privately on the server first.');
            return EXIT_ERROR;
        }
        if(!filter_var($email,FILTER_VALIDATE_EMAIL) || !hash_equals($owner,$email)) {
            CLI::error('The requested account does not match the configured owner email.');
            return EXIT_ERROR;
        }
        $db=db_connect();
        $user=$db->table('users')->where('email',$email)->get()->getRowArray();
        if(!$user) { CLI::error('No user account exists for the configured owner email. Register first.'); return EXIT_ERROR; }
        if(empty($user['email_verified_at'])) { CLI::error('Verify the owner email before administrator promotion.'); return EXIT_ERROR; }
        if(($user['status']??'')!=='active') { CLI::error('The owner account must be active before promotion.'); return EXIT_ERROR; }
        $other=$db->table('users')->where('role','admin')->where('id !=',(int)$user['id'])->countAllResults();
        if($other>0) { CLI::error('An administrator already exists. Use the current admin panel to manage roles.'); return EXIT_ERROR; }
        $db->transBegin();
        try {
            $db->query("SELECT id FROM users WHERE id=? FOR UPDATE",[(int)$user['id']]);
            $db->table('users')->where('id',(int)$user['id'])->update(['role'=>'admin']);
            if($db->transStatus()===false) throw new \\RuntimeException('Administrator bootstrap failed.');
            $db->transCommit();
        } catch(\\Throwable $e) {
            $db->transRollback();
            CLI::error('Administrator promotion failed. Check server logs.');
            log_message('error','Owner administrator bootstrap failed: '.$e->getMessage());
            return EXIT_ERROR;
        }
        CLI::write('Verified configured owner promoted to administrator.','green');
        return EXIT_SUCCESS;
    }
}
