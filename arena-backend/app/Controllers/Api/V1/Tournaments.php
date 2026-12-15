<?php
namespace App\Controllers\Api\V1;

use App\Libraries\WalletLedgerService;
use CodeIgniter\RESTful\ResourceController;
use RuntimeException;

class Tournaments extends ResourceController
{
    protected $format = 'json';

    public function index()
    {
        $rows = db_connect()->table('tournaments t')
            ->select('t.id,t.title,t.status,t.entry_fee_paise,t.prize_pool_paise,t.max_participants,t.registered_count,t.start_time,t.end_time,t.is_featured,t.is_igl,g.name AS game_name,m.name AS mode_name')
            ->join('games g', 'g.id=t.game_id')
            ->join('game_modes m', 'm.id=t.mode_id', 'left')
            ->whereIn('t.status', ['upcoming', 'registration_open', 'full', 'live'])
            ->orderBy('t.start_time', 'ASC')
            ->limit(100)
            ->get()->getResultArray();

        return $this->respond(['tournaments' => $rows]);
    }

    public function book($id)
    {
        $uid = (int) $this->request->getHeaderLine('X-Arena-Authenticated-User');
        $key = trim($this->request->getHeaderLine('Idempotency-Key'));
        if (strlen($key) < 8 || strlen($key) > 80) {
            return $this->failValidationErrors('Idempotency-Key header (8-80 characters) is required.');
        }

        $db = db_connect();
        $old = $db->table('idempotency_keys')->where('user_id', $uid)
            ->where('idempotency_key', $key)->get()->getRowArray();
        if ($old && $old['response_json']) {
            return $this->respond(json_decode($old['response_json'], true));
        }

        $db->transBegin();
        try {
            $t = $db->query('SELECT * FROM tournaments WHERE id = ? FOR UPDATE', [(int) $id])->getRowArray();
            if (!$t || $t['status'] !== 'registration_open') {
                $db->transRollback();
                return $this->fail('Tournament is not accepting registrations.', 409);
            }
            if ($db->table('tournament_registrations')->where('tournament_id', (int) $id)
                ->where('user_id', $uid)->countAllResults() > 0) {
                $db->transRollback();
                return $this->fail('Already registered.', 409);
            }
            if ((int) $t['max_participants'] > 0 && (int) $t['registered_count'] >= (int) $t['max_participants']) {
                $db->transRollback();
                return $this->fail('Tournament is full.', 409);
            }

            $fee = (int) $t['entry_fee_paise'];
            if ($fee > 0 && getenv('ARENA_LIVE_MONEY_ENABLED') !== 'true') {
                $db->transRollback();
                return $this->fail('Paid entry is disabled pending legal and payment-provider approval.', 403);
            }

            $db->table('idempotency_keys')->insert([
                'user_id' => $uid,
                'idempotency_key' => $key,
                'operation' => 'tournament_book',
            ]);

            $allocation = ['deposit' => 0, 'winnings' => 0, 'bonus' => 0];
            if ($fee > 0) {
                $ledgerKey = hash('sha256', 'tournament-entry:' . $uid . ':' . $key);
                $allocation = WalletLedgerService::debitTournamentEntry($db, $uid, (int) $id, $fee, $ledgerKey);
            }

            $db->table('tournament_registrations')->insert([
                'tournament_id' => (int) $id,
                'user_id' => $uid,
                'entry_fee_paise' => $fee,
                'entry_deposit_paise' => $allocation['deposit'],
                'entry_winnings_paise' => $allocation['winnings'],
                'entry_bonus_paise' => $allocation['bonus'],
            ]);
            $db->table('tournaments')->where('id', (int) $id)
                ->set('registered_count', 'registered_count + 1', false)->update();

            $payload = [
                'success' => true,
                'registration' => [
                    'tournament_id' => (int) $id,
                    'user_id' => $uid,
                    'entry_fee_paise' => $fee,
                    'status' => 'registered',
                ],
            ];
            $db->table('idempotency_keys')->where('user_id', $uid)
                ->where('idempotency_key', $key)->update(['response_json' => json_encode($payload)]);

            if ($db->transStatus() === false) {
                throw new RuntimeException('Booking transaction failed.');
            }
            $db->transCommit();
            return $this->respondCreated($payload);
        } catch (\Throwable $e) {
            $db->transRollback();
            log_message('error', 'Tournament booking failed: ' . $e->getMessage());
            if ($e instanceof RuntimeException) {
                return $this->fail($e->getMessage(), 409);
            }
            return $this->failServerError('Could not complete tournament booking.');
        }
    }
}
