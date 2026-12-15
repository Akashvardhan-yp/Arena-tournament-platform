<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

final class Health extends ResourceController
{
    protected $format='json';

    public function index()
    {
        try {
            $db=db_connect();
            $db->initialize();
            $db->query('SELECT 1');
        } catch(\Throwable $e) {
            log_message('error','Arena League database health check failed: '.$e->getMessage());
            return $this->respond([
                'service'=>'arena-league-api',
                'status'=>'degraded',
                'api_version'=>'v1',
                'database'=>'unavailable',
                'timestamp'=>gmdate(DATE_ATOM),
            ],503);
        }
        return $this->respond([
            'service'=>'arena-league-api',
            'status'=>'ok',
            'api_version'=>'v1',
            'database'=>'connected',
            'timestamp'=>gmdate(DATE_ATOM),
            'live_money_enabled'=>filter_var(getenv('ARENA_LIVE_MONEY_ENABLED')?:'false',FILTER_VALIDATE_BOOLEAN),
        ]);
    }
}
