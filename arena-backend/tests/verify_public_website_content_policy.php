<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/app/Libraries/MoneyFeaturePolicy.php';
require_once dirname(__DIR__) . '/app/Libraries/PublicWebsiteContentPolicy.php';

use App\Libraries\PublicWebsiteContentPolicy;

function expectPublicPolicy(bool $condition, string $message): void
{
    if (!$condition) {
        fwrite(STDERR, 'Public website policy failed: ' . $message . PHP_EOL);
        exit(1);
    }
}

$payload = [
    'site' => ['site_name' => 'Arena League', 'hero_subtext' => 'Win cash and withdraw instantly.'],
    'tournaments' => [
        ['id' => 1, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 0, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 0],
        ['id' => 2, 'entry_fee_paise' => 2900, 'prize_pool_paise' => 500000, 'entry_coins' => 0, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 0],
        ['id' => 3, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 100, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 0],
        ['id' => 4, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 0, 'per_kill_amount_paise' => 500, 'is_sunday_special' => 0],
        ['id' => 5, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 0, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 1],
    ],
    'tournament_categories' => [
        ['entry_fee' => '₹29', 'prize_pool' => '₹25,000', 'description' => 'Cash prize events with instant payout.'],
    ],
    'featured_tournament' => ['id' => 2, 'entry_fee_paise' => 2900, 'prize_pool_paise' => 500000, 'entry_fee' => '₹29', 'prize_pool' => '₹50,000'],
    'trust_badges' => [['label' => 'Instant Withdrawals']],
    'stat_tiles' => [['value' => '5L+', 'label' => 'Active Players']],
    'partner_program' => [['headline' => 'Earn commissions']],
    'partner_benefits' => [['title' => 'Fast Payouts']],
    'recommended_features' => [['label' => 'Instant Wallet Withdrawals'], ['label' => 'Published schedules']],
    'other_platforms_drawbacks' => [['label' => 'Delayed withdrawals']],
    'faqs' => [
        ['question' => 'How fast are withdrawals?', 'answer' => 'Instantly.'],
        ['question' => 'How do I reset my password?', 'answer' => 'Use the reset link.'],
        ['question' => 'Are matches cheat-free?', 'answer' => 'Our anti-cheat system guarantees every match.'],
        ['question' => 'How do I join the Partner Program?', 'answer' => 'Earn commissions and get fast payouts.'],
    ],
];

putenv('ARENA_MARKET_COUNTRY=IN');
$safe = PublicWebsiteContentPolicy::apply($payload);
expectPublicPolicy($safe['site']['hero_headline'] === 'Play. Compete. Grow.', 'India hero headline is factual.');
expectPublicPolicy(!empty($safe['site']['trust_enabled']) === false, 'Unverified trust badges are hidden.');
expectPublicPolicy(count($safe['tournaments']) === 1 && (int)$safe['tournaments'][0]['id'] === 1, 'Cash, coin-entry, per-kill and Sunday Special tournaments are not listed.');
expectPublicPolicy($safe['tournament_categories'][0]['entry_fee'] === 'Free', 'Category entry price is not advertised.');
expectPublicPolicy($safe['tournament_categories'][0]['prize_pool'] === 'Non-cash participation points', 'Category cash prize claims are removed.');
expectPublicPolicy($safe['featured_tournament'] === null, 'Paid featured tournaments are hidden.');
$coinFeatured = $payload;
$coinFeatured['featured_tournament'] = ['id' => 3, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 100, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 0];
expectPublicPolicy(PublicWebsiteContentPolicy::apply($coinFeatured)['featured_tournament'] === null, 'Coin-entry featured tournaments are hidden.');
$perKillFeatured = $payload;
$perKillFeatured['featured_tournament'] = ['id' => 4, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 0, 'per_kill_amount_paise' => 500, 'is_sunday_special' => 0];
expectPublicPolicy(PublicWebsiteContentPolicy::apply($perKillFeatured)['featured_tournament'] === null, 'Per-kill reward featured tournaments are hidden.');
$sundayFeatured = $payload;
$sundayFeatured['featured_tournament'] = ['id' => 5, 'entry_fee_paise' => 0, 'prize_pool_paise' => 0, 'entry_coins' => 0, 'per_kill_amount_paise' => 0, 'is_sunday_special' => 1];
expectPublicPolicy(PublicWebsiteContentPolicy::apply($sundayFeatured)['featured_tournament'] === null, 'Sunday Special featured tournaments are hidden.');
expectPublicPolicy($safe['trust_badges'] === [] && $safe['stat_tiles'] === [], 'Unverified trust/traffic figures are hidden.');
expectPublicPolicy($safe['partner_program'] === [] && $safe['partner_benefits'] === [], 'Unverified commission claims are hidden.');
expectPublicPolicy(count($safe['recommended_features']) === 1, 'Cash/wallet recommendations are filtered.');
expectPublicPolicy(count($safe['faqs']) === 1, 'Payment/withdrawal FAQs are filtered.');

putenv('ARENA_MARKET_COUNTRY=US');
$outsideIndia = PublicWebsiteContentPolicy::apply($payload);
expectPublicPolicy($outsideIndia === $payload, 'Other markets retain the configured CMS payload.');

putenv('ARENA_MARKET_COUNTRY=');
$defaultIndia = PublicWebsiteContentPolicy::apply($payload);
expectPublicPolicy($defaultIndia['featured_tournament'] === null, 'Unspecified market defaults to India.');

fwrite(STDOUT, 'Public website market policy checks passed.' . PHP_EOL);
