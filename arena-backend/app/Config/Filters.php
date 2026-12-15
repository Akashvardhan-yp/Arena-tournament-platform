<?php
namespace Config;
use CodeIgniter\Config\Filters as BaseFilters;
class Filters extends BaseFilters
{
    public array $aliases = [
        'csrf'=>\CodeIgniter\Filters\CSRF::class,
        'toolbar'=>\CodeIgniter\Filters\DebugToolbar::class,
        'honeypot'=>\CodeIgniter\Filters\Honeypot::class,
        'invalidchars'=>\CodeIgniter\Filters\InvalidChars::class,
        'secureheaders'=>\CodeIgniter\Filters\SecureHeaders::class,
        'api-auth'=>\App\Filters\ApiAuthFilter::class,
    ];
    public array $globals=['before'=>[],'after'=>['toolbar']];
    public array $methods=[];
    public array $filters=[];
}
