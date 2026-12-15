<?php
namespace App\Commands;
use CodeIgniter\CLI\BaseCommand;
use CodeIgniter\CLI\CLI;

class PromoteAdmin extends BaseCommand
{
    protected $group='Arena League';
    protected $name='arena:promote-admin';
    protected $description='Promote the initial Arena League owner account to administrator.';
    protected $usage='arena:promote-admin email@example.com';
    protected $arguments=['email'=>'Email address of the existing owner account'];

    public function run(array $params)
    {
        $email=strtolower(trim((string)($params[0]??'')));
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)) { CLI::error('A valid account email is required.'); return EXIT_ERROR; }
        $db=db_connect();
        $user=$db->table('users')->where('email',$email)->get()->getRowArray();
        if(!$user) { CLI::error('No user account exists for that email. Register and verify it first.'); return EXIT_ERROR; }
        $other=$db->table('users')->where('role','admin')->where('id !=',(int)$user['id'])->countAllResults();
        if($other>0) { CLI::error('An administrator already exists. Use the current admin panel to manage roles.'); return EXIT_ERROR; }
        $db->table('users')->where('id',(int)$user['id'])->update(['role'=>'admin']);
        CLI::write('Administrator role assigned to '.$email,'green');
        return EXIT_SUCCESS;
    }
}
