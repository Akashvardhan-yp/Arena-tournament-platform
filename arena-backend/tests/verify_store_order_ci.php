<?php
declare(strict_types=1);

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

if ($argc !== 3) {
    fwrite(STDERR, "Usage: php verify_store_order_ci.php PRODUCT_ID ORDER_ID" . PHP_EOL);
    exit(2);
}

$productId = filter_var($argv[1], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$orderId = filter_var($argv[2], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!$productId || !$orderId) {
    fwrite(STDERR, "Product and order IDs must be positive integers." . PHP_EOL);
    exit(2);
}

try {
    $db = new mysqli('127.0.0.1', 'arena_app', 'arena_test_password', 'arena_league', 3306);
    $productQuery = $db->prepare('SELECT stock_quantity FROM store_products WHERE id = ?');
    $productQuery->bind_param('i', $productId);
    $productQuery->execute();
    $product = $productQuery->get_result()->fetch_assoc();

    $ledgerQuery = $db->prepare('SELECT COUNT(*) AS entry_count FROM wallet_ledger WHERE reference_type = ? AND reference_id = ?');
    $referenceType = 'store_order';
    $ledgerQuery->bind_param('si', $referenceType, $orderId);
    $ledgerQuery->execute();
    $ledger = $ledgerQuery->get_result()->fetch_assoc();

    if (!$product || (int) $product['stock_quantity'] !== 4 || (int) ($ledger['entry_count'] ?? 0) !== 1) {
        fwrite(STDERR, 'Wallet order retry changed stock or posted more than one ledger debit.' . PHP_EOL);
        exit(1);
    }

    fwrite(STDOUT, 'Wallet checkout retry verified: one order, one debit, one stock reduction.' . PHP_EOL);
} catch (Throwable $error) {
    fwrite(STDERR, 'Wallet checkout verification failed: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
