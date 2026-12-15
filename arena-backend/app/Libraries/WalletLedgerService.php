<?php
namespace App\Libraries;

use CodeIgniter\Database\BaseConnection;
use RuntimeException;

/**
 * Bucket-aware wallet mutations. Call only inside an existing DB transaction.
 * All amounts are integer paise; wallet_ledger is append-only by application policy.
 */
final class WalletLedgerService
{
    /**
     * Deduct bonus (within configured cap), then deposit funds, then winnings.
     * Returns the exact bucket allocation to persist on the registration for refunds.
     */
    public static function debitTournamentEntry(
        BaseConnection $db,
        int $userId,
        int $tournamentId,
        int $feePaise,
        string $idempotencyKey
    ): array {
        if ($feePaise < 0) {
            throw new RuntimeException('Entry fee cannot be negative.');
        }
        if ($feePaise === 0) {
            return ['deposit' => 0, 'winnings' => 0, 'bonus' => 0];
        }

        $wallet = $db->query(
            'SELECT * FROM wallet_accounts WHERE user_id = ? FOR UPDATE',
            [$userId]
        )->getRowArray();
        if (!$wallet || $wallet['status'] !== 'active') {
            throw new RuntimeException('Wallet is unavailable.');
        }

        $deposit = (int) $wallet['deposit_paise'];
        $winnings = (int) $wallet['winnings_paise'];
        $bonus = (int) $wallet['bonus_paise'];
        $total = $deposit + $winnings + $bonus;
        if ($total < $feePaise) {
            throw new RuntimeException('Insufficient wallet balance.');
        }

        $settings = $db->table('economy_settings')->where('id', 1)->get()->getRowArray();
        $bonusPercent = max(0.0, min(100.0, (float) ($settings['max_bonus_percent_per_entry'] ?? 0)));
        $bonusCap = (int) floor($feePaise * $bonusPercent / 100);
        $bonusUsed = min($bonus, $bonusCap, $feePaise);
        $remaining = $feePaise - $bonusUsed;

        $depositUsed = min($deposit, $remaining);
        $remaining -= $depositUsed;

        $winningsUsed = min($winnings, $remaining);
        $remaining -= $winningsUsed;
        if ($remaining !== 0) {
            throw new RuntimeException('Insufficient eligible wallet funds.');
        }

        $newDeposit = $deposit - $depositUsed;
        $newWinnings = $winnings - $winningsUsed;
        $newBonus = $bonus - $bonusUsed;
        $newTotal = $newDeposit + $newWinnings + $newBonus;

        $db->table('wallet_accounts')->where('id', $wallet['id'])->update([
            'deposit_paise' => $newDeposit,
            'winnings_paise' => $newWinnings,
            'bonus_paise' => $newBonus,
        ]);

        $db->table('wallet_ledger')->insert([
            'wallet_account_id' => $wallet['id'],
            'user_id' => $userId,
            'entry_type' => 'tournament_entry',
            'amount_paise' => -$feePaise,
            'balance_after_paise' => $newTotal,
            'deposit_delta_paise' => -$depositUsed,
            'winnings_delta_paise' => -$winningsUsed,
            'bonus_delta_paise' => -$bonusUsed,
            'reference_type' => 'tournament',
            'reference_id' => $tournamentId,
            'idempotency_key' => $idempotencyKey,
            'description' => 'Tournament entry fee',
        ]);

        return [
            'deposit' => $depositUsed,
            'winnings' => $winningsUsed,
            'bonus' => $bonusUsed,
        ];
    }

    /**
     * Restore exactly the same buckets used by the original booking.
     * Caller must lock the registration and run within a DB transaction.
     */
    public static function refundTournamentEntry(
        BaseConnection $db,
        array $registration,
        int $tournamentId,
        string $idempotencyKey
    ): bool {
        $fee = (int) ($registration['entry_fee_paise'] ?? 0);
        $deposit = (int) ($registration['entry_deposit_paise'] ?? 0);
        $winnings = (int) ($registration['entry_winnings_paise'] ?? 0);
        $bonus = (int) ($registration['entry_bonus_paise'] ?? 0);

        if ($fee <= 0) {
            return false;
        }
        if (($deposit + $winnings + $bonus) !== $fee) {
            throw new RuntimeException('Registration has no reconciled wallet bucket allocation; manual review required.');
        }

        $existing = $db->table('wallet_ledger')->where('idempotency_key', $idempotencyKey)->countAllResults();
        if ($existing > 0) {
            return false;
        }

        $wallet = $db->query(
            'SELECT * FROM wallet_accounts WHERE user_id = ? FOR UPDATE',
            [(int) $registration['user_id']]
        )->getRowArray();
        if (!$wallet) {
            throw new RuntimeException('Wallet missing for registered player.');
        }

        $newDeposit = (int) $wallet['deposit_paise'] + $deposit;
        $newWinnings = (int) $wallet['winnings_paise'] + $winnings;
        $newBonus = (int) $wallet['bonus_paise'] + $bonus;
        $newTotal = $newDeposit + $newWinnings + $newBonus;

        $db->table('wallet_accounts')->where('id', $wallet['id'])->update([
            'deposit_paise' => $newDeposit,
            'winnings_paise' => $newWinnings,
            'bonus_paise' => $newBonus,
        ]);

        $db->table('wallet_ledger')->insert([
            'wallet_account_id' => $wallet['id'],
            'user_id' => (int) $registration['user_id'],
            'entry_type' => 'tournament_refund',
            'amount_paise' => $fee,
            'balance_after_paise' => $newTotal,
            'deposit_delta_paise' => $deposit,
            'winnings_delta_paise' => $winnings,
            'bonus_delta_paise' => $bonus,
            'reference_type' => 'tournament',
            'reference_id' => $tournamentId,
            'idempotency_key' => $idempotencyKey,
            'description' => 'Automatic refund for cancelled tournament',
        ]);
        return true;
    }
}
