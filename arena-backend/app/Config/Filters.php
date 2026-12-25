<?php
namespace Config;

use CodeIgniter\Config\Filters as BaseFilters;

class Filters extends BaseFilters
{
    public array $aliases = [
        'csrf' => \CodeIgniter\Filters\CSRF::class,
        'toolbar' => \CodeIgniter\Filters\DebugToolbar::class,
        'honeypot' => \CodeIgniter\Filters\Honeypot::class,
        'invalidchars' => \CodeIgniter\Filters\InvalidChars::class,
        'secureheaders' => \CodeIgniter\Filters\SecureHeaders::class,
        'api-auth' => \App\Filters\ApiAuthFilter::class,
        'cors' => \CodeIgniter\Filters\Cors::class,
    ];

    // Keep the API free of web-only forced-HTTPS, page-cache and debug-toolbar filters.
    public array $required = ['before' => [], 'after' => []];
    public array $globals = ['before' => ['cors'], 'after' => []];
    public array $methods = [];
    public array $filters = [];
}
