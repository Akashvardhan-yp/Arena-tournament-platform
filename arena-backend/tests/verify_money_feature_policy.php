<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Libraries/MoneyFeaturePolicy.php';

use App\Libraries\MoneyFeaturePolicy;

function expectPolicy(bool $expected, string $scenario): void
{
    $actual = MoneyFeaturePolicy::isEnabled();
    if ($actual !== $expected) {
        fwrite(STDERR, 'Money policy failed: ' . $scenario . PHP_EOL);
        exit(1);
    }
}

putenv('ARENA_MARKET_COUNTRY=IN');
putenv('ARENA_LIVE_MONEY_ENABLED=true');
putenv('ARENA_GAMING_MONEY_LEGAL_APPROVED=true');
putenv('ARENA_PAYMENT_PROVIDER_APPROVED=true');
expectPolicy(false, 'India must remain locked even when every legacy approval flag is true');

putenv('ARENA_MARKET_COUNTRY=US');
putenv('ARENA_GAMING_MONEY_LEGAL_APPROVED=false');
putenv('ARENA_PAYMENT_PROVIDER_APPROVED=true');
expectPolicy(false, 'A non-India market must remain locked without legal approval');

putenv('ARENA_GAMING_MONEY_LEGAL_APPROVED=true');
putenv('ARENA_PAYMENT_PROVIDER_APPROVED=false');
expectPolicy(false, 'A non-India market must remain locked without provider approval');

putenv('ARENA_PAYMENT_PROVIDER_APPROVED=true');
expectPolicy(true, 'A non-India deployment requires all three server-side flags');

putenv('ARENA_MARKET_COUNTRY=');
expectPolicy(false, 'An empty or omitted market setting must default to India');

fwrite(STDOUT, 'Gaming money market policy checks passed.' . PHP_EOL);
