<?php
declare(strict_types=1);

namespace App\Libraries;

/**
 * Prevent unsupported cash, payout and trust claims from reaching the public
 * India website while game-linked money features are disabled by policy.
 * This transforms the API response only; it does not alter stored CMS content.
 */
final class PublicWebsiteContentPolicy
{
    public static function apply(array $payload): array
    {
        if (!MoneyFeaturePolicy::isIndiaMarket()) {
            return $payload;
        }

        $site = is_array($payload['site'] ?? null) ? $payload['site'] : [];
        $site['site_name'] = ($site['site_name'] ?? '') ?: 'Arena League';
        $site['hero_headline'] = 'Play. Compete. Grow.';
        $site['hero_subtext'] = 'Discover community tournaments, published schedules and match updates. Create your Arena League account to participate in free-entry events.';
        $site['trust_enabled'] = false;
        $site['featured_enabled'] = false;
        $site['partner_enabled'] = false;
        $site['comparison_enabled'] = false;
        $payload['site'] = $site;

        $payload['tournaments'] = array_values(array_filter(
            (array) ($payload['tournaments'] ?? []),
            static fn (array $row): bool =>
                (int) ($row['entry_fee_paise'] ?? 0) === 0
                && (int) ($row['prize_pool_paise'] ?? 0) === 0
                && (int) ($row['entry_coins'] ?? 0) === 0
                && (int) ($row['per_kill_amount_paise'] ?? 0) === 0
                && (int) ($row['is_sunday_special'] ?? 0) === 0
        ));

        $payload['tournament_categories'] = array_map(
            static function (array $row): array {
                $row['entry_fee'] = 'Free';
                $row['prize_pool'] = 'Non-cash participation points';
                $row['fair_play_badge'] = 'Event rules published';
                if (preg_match('/cash|withdraw|deposit|payout|commission|wallet|paid|prize money/i', (string) ($row['description'] ?? ''))) {
                    $row['description'] = 'Free-entry community events with published rules and schedules.';
                }
                return $row;
            },
            (array) ($payload['tournament_categories'] ?? [])
        );

        // A featured item must be linked to a real, free-entry, non-cash tournament.
        // Cash figures are never inferred from CMS display strings.
        $featured = $payload['featured_tournament'] ?? null;
        $payload['featured_tournament'] = is_array($featured)
            && (int) ($featured['id'] ?? 0) > 0
            && (int) ($featured['entry_fee_paise'] ?? 0) === 0
            && (int) ($featured['prize_pool_paise'] ?? 0) === 0
            && (int) ($featured['entry_coins'] ?? 0) === 0
            && (int) ($featured['per_kill_amount_paise'] ?? 0) === 0
            && (int) ($featured['is_sunday_special'] ?? 0) === 0
                ? array_merge($featured, [
                    'entry_fee' => 'Free',
                    'prize_pool' => 'Non-cash participation points',
                    'is_live' => false,
                ])
                : null;

        // Do not publish unverified user counts, payout metrics, trust badges,
        // cash-related FAQs, affiliate commissions or competitor comparisons.
        $payload['trust_badges'] = [];
        $payload['stat_tiles'] = [];
        $payload['partner_program'] = [];
        $payload['partner_benefits'] = [];
        $payload['partners'] = [];
        $payload['other_platforms_drawbacks'] = [];
        $payload['recommended_features'] = array_values(array_filter(
            (array) ($payload['recommended_features'] ?? []),
            static fn (array $row): bool => !preg_match(
                '/cash|withdraw|deposit|payout|commission|wallet|paid|prize money|earn money/i',
                (string) ($row['label'] ?? $row['title'] ?? '')
            )
        ));
        $payload['faqs'] = array_values(array_filter(
            (array) ($payload['faqs'] ?? []),
            static fn (array $row): bool => !preg_match(
                '/cash|withdraw|deposit|payout|commission|wallet|paid tournament|entry fee|payment|upi|prize money|anti.?cheat|cheat.?free|fairplay|guarantee|partner program|instant withdrawal/i',
                (string) (($row['question'] ?? '') . ' ' . ($row['answer'] ?? ''))
            )
        ));

        return $payload;
    }
}
