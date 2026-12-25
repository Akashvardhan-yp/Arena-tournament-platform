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
        $cacheHandler = strtolower(trim((string)(getenv('ARENA_CACHE_HANDLER') ?: 'file')));
        $cacheStatus = $cacheHandler;
        if ($cacheHandler === 'redis') {
            $probeKey = 'arena_health_probe_' . bin2hex(random_bytes(8));
            try {
                $cache = service('cache');
                if (!$cache->save($probeKey, 'ok', 5) || $cache->get($probeKey) !== 'ok') {
                    throw new \\RuntimeException('Redis cache probe did not round-trip.');
                }
                $cache->delete($probeKey);
                $cacheStatus = 'connected';
            } catch (\\Throwable $e) {
                log_message('error', 'Arena League Redis health check failed: '.$e->getMessage());
                return $this->respond([
                    'service'=>'arena-league-api',
                    'status'=>'degraded',
                    'api_version'=>'v1',
                    'database'=>'connected',
                    'cache'=>'unavailable',
                    'timestamp'=>gmdate(DATE_ATOM),
                ],503);
            }
        }

        return $this->respond([
            'service'=>'arena-league-api',
            'status'=>'ok',
            'api_version'=>'v1',
            'database'=>'connected',
            'cache'=>$cacheStatus,
            'timestamp'=>gmdate(DATE_ATOM),
            'live_money_enabled'=>\\App\\Libraries\\MoneyFeaturePolicy::isEnabled(),
        ]);
    }
}
