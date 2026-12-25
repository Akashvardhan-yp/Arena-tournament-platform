<?php
declare(strict_types=1);

namespace App\Libraries;

/**
 * Central server-side policy for game-linked deposits, stakes and cash rewards.
 *
 * The market is an installation setting, never a value supplied by a client.
 * India is the conservative default. In India, online-money-game flows remain
 * disabled even if an operator accidentally sets the legacy live-money flag.
 * Other markets require explicit legal and payment-provider approval flags.
 */
final class MoneyFeaturePolicy
{
    public const DEFAULT_MARKET_COUNTRY = 'IN';

    public static function marketCountry(): string
    {
        $country = strtoupper(trim((string)(getenv('ARENA_MARKET_COUNTRY') ?: self::DEFAULT_MARKET_COUNTRY)));
        return preg_match('/^[A-Z]{2}$/', $country) === 1 ? $country : 'IN';
    }

    public static function isIndiaMarket(): bool
    {
        return self::marketCountry() === 'IN';
    }

    public static function isEnabled(): bool
    {
        if (self::isIndiaMarket()) {
            return false;
        }

        return self::flag('ARENA_LIVE_MONEY_ENABLED')
            && self::flag('ARENA_GAMING_MONEY_LEGAL_APPROVED')
            && self::flag('ARENA_PAYMENT_PROVIDER_APPROVED');
    }

    private static function flag(string $name): bool
    {
        $value = getenv($name);
        return filter_var($value === false ? 'false' : $value, FILTER_VALIDATE_BOOLEAN);
    }
}
