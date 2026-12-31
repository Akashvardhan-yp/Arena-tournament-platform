<?php
declare(strict_types=1);

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    $db = new mysqli('127.0.0.1', 'arena_app', 'arena_test_password', 'arena_league', 3306);
    $email = 'smoke@example.com';
    $userQuery = $db->prepare('SELECT id FROM users WHERE email = ?');
    $userQuery->bind_param('s', $email);
    $userQuery->execute();
    $user = $userQuery->get_result()->fetch_assoc();
    if (!$user) {
        throw new RuntimeException('Smoke test user was not created.');
    }

    $userId = (int) $user['id'];
    $profileQuery = $db->prepare('SELECT id FROM player_profiles WHERE user_id = ?');
    $profileQuery->bind_param('i', $userId);
    $profileQuery->execute();
    $profile = $profileQuery->get_result()->fetch_assoc();
    if (!$profile) {
        throw new RuntimeException('Smoke test player profile was not created.');
    }

    $verified = $db->prepare('UPDATE users SET email_verified_at = NOW() WHERE id = ?');
    $verified->bind_param('i', $userId);
    $verified->execute();

    $deposit = 5000;
    $winnings = 3000;
    $bonus = 9000;
    $wallet = $db->prepare('UPDATE wallet_accounts SET deposit_paise = ?, winnings_paise = ?, bonus_paise = ? WHERE user_id = ?');
    $wallet->bind_param('iiii', $deposit, $winnings, $bonus, $userId);
    $wallet->execute();

    $playerId = (int) $profile['id'];
    $fullName = 'CI Store Smoke';
    $phone = '9876543210';
    $line1 = '1 Test Road';
    $city = 'Bengaluru';
    $state = 'Karnataka';
    $pincode = '560001';
    $isDefault = 1;
    $addressInsert = $db->prepare('INSERT INTO store_addresses (player_id, full_name, phone, line1, city, state, pincode, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
    $addressInsert->bind_param('issssssi', $playerId, $fullName, $phone, $line1, $city, $state, $pincode, $isDefault);
    $addressInsert->execute();
    $addressId = (int) $addressInsert->insert_id;

    $productName = 'CI Wallet Product';
    $price = 2500;
    $stock = 5;
    $outOfStock = 0;
    $active = 1;
    $productInsert = $db->prepare('INSERT INTO store_products (name, price_paise, stock_quantity, out_of_stock, is_active) VALUES (?, ?, ?, ?, ?)');
    $productInsert->bind_param('siiii', $productName, $price, $stock, $outOfStock, $active);
    $productInsert->execute();
    $productId = (int) $productInsert->insert_id;

    fwrite(STDOUT, $addressId . ' ' . $productId . PHP_EOL);
} catch (Throwable $error) {
    fwrite(STDERR, 'Could not seed wallet checkout smoke test: ' . $error->getMessage() . PHP_EOL);
    exit(1);
}
