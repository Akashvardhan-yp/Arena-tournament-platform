<?php

namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

final class Health extends ResourceController
{
    protected $format = 'json';

    public function index()
    {
        return $this->respond([
            'service' => 'arena-league-api',
            'status' => 'ok',
            'api_version' => 'v1',
            'timestamp' => gmdate(DATE_ATOM),
            'live_money_enabled' => filter_var(
                getenv('ARENA_LIVE_MONEY_ENABLED') ?: 'false',
                FILTER_VALIDATE_BOOLEAN
            ),
        ]);
    }
}
