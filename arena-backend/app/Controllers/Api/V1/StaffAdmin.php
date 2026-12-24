<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class StaffAdmin extends ResourceController
{
    protected $format = 'json';

    private const ALLOWED = [
        'dashboard', 'game', 'tournament', 'tournament_schedule', 'users',
        'wallet_approvals', 'community', 'website_management', 'support',
        'partner_program', 'video_hub',
    ];

    private function adminId(): int
    {
        return $this->request->getHeaderLine('X-Arena-Authenticated-Role') === 'admin'
            ? (int) $this->request->getHeaderLine('X-Arena-Authenticated-User')
            : 0;
    }

    private function cleanPermissions(array $permissions): array
    {
        return array_values(array_unique(array_intersect(
            self::ALLOWED,
            array_map(static fn ($value) => is_string($value) ? trim($value) : '', $permissions)
        )));
    }

    public function index()
    {
        if (!$this->adminId()) {
            return $this->failForbidden('Administrator access required.');
        }

        $db = db_connect();
        $rows = $db->table('staff_members s')
            ->select('s.user_id,s.status,s.created_at,u.email,p.username,p.id AS player_id')
            ->join('users u', 'u.id=s.user_id')
            ->join('player_profiles p', 'p.user_id=u.id', 'left')
            ->orderBy('s.id', 'DESC')
            ->get()->getResultArray();

        foreach ($rows as &$row) {
            $row['permissions'] = array_column(
                $db->table('staff_permissions')
                    ->select('permission_key')
                    ->where('staff_user_id', $row['user_id'])
                    ->get()->getResultArray(),
                'permission_key'
            );
            $row['user_id'] = (int) $row['user_id'];
            $row['player_id'] = $row['player_id'] === null ? null : (int) $row['player_id'];
        }
        unset($row);

        return $this->respond(['staff' => $rows]);
    }

    public function create()
    {
        $admin = $this->adminId();
        if (!$admin) {
            return $this->failForbidden('Administrator access required.');
        }

        $data = $this->request->getJSON(true) ?? [];
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->failValidationErrors('Enter a valid staff account email.');
        }

        $db = db_connect();
        $user = $db->table('users')->where('email', $email)->get()->getRowArray();
        if (!$user) {
            return $this->failNotFound('Create the staff member account before granting staff access.');
        }
        if ((int) $user['id'] === $admin || ($user['role'] ?? '') === 'admin') {
            return $this->failValidationErrors('An administrator account cannot be added as staff.');
        }

        $permissions = $this->cleanPermissions((array) ($data['permissions'] ?? []));
        if (!$permissions) {
            return $this->failValidationErrors('Choose at least one valid staff permission.');
        }

        $db->transBegin();
        try {
            $db->table('users')->where('id', $user['id'])->update(['role' => 'staff']);
            $db->table('staff_members')->replace([
                'user_id' => $user['id'],
                'status' => 'active',
                'invited_by' => $admin,
            ]);
            $db->table('staff_permissions')->where('staff_user_id', $user['id'])->delete();
            foreach ($permissions as $permission) {
                $db->table('staff_permissions')->insert([
                    'staff_user_id' => $user['id'],
                    'permission_key' => $permission,
                    'granted_by' => $admin,
                ]);
            }
            $db->table('audit_logs')->insert([
                'actor_user_id' => $admin,
                'action' => 'staff.create_or_update',
                'entity_type' => 'staff_member',
                'entity_id' => $user['id'],
                'metadata' => json_encode(['permissions' => $permissions]),
            ]);
            if ($db->transStatus() === false) {
                throw new \RuntimeException('Staff transaction failed.');
            }
            $db->transCommit();
        } catch (\Throwable $error) {
            $db->transRollback();
            log_message('error', 'Staff create/update failed: ' . $error->getMessage());
            return $this->failServerError('Could not save staff member.');
        }

        return $this->respond(['success' => true, 'user_id' => (int) $user['id'], 'permissions' => $permissions]);
    }

    public function updatePermissions($userId)
    {
        $admin = $this->adminId();
        if (!$admin) {
            return $this->failForbidden('Administrator access required.');
        }

        $db = db_connect();
        $staff = $db->table('staff_members')->where('user_id', (int) $userId)->get()->getRowArray();
        if (!$staff) {
            return $this->failNotFound('Staff member not found.');
        }

        $data = $this->request->getJSON(true) ?? [];
        $permissions = $this->cleanPermissions((array) ($data['permissions'] ?? []));
        if (!$permissions) {
            return $this->failValidationErrors('Choose at least one valid staff permission.');
        }

        $db->transBegin();
        $db->table('staff_permissions')->where('staff_user_id', (int) $userId)->delete();
        foreach ($permissions as $permission) {
            $db->table('staff_permissions')->insert([
                'staff_user_id' => (int) $userId,
                'permission_key' => $permission,
                'granted_by' => $admin,
            ]);
        }
        $db->table('audit_logs')->insert([
            'actor_user_id' => $admin,
            'action' => 'staff.permissions.update',
            'entity_type' => 'staff_member',
            'entity_id' => (int) $userId,
            'metadata' => json_encode(['permissions' => $permissions]),
        ]);
        if ($db->transStatus() === false) {
            $db->transRollback();
            return $this->failServerError('Could not update staff permissions.');
        }
        $db->transCommit();

        // Force a fresh login so the next token carries the new permission set.
        $db->table('api_tokens')->where('user_id', (int) $userId)->delete();
        return $this->respond(['success' => true, 'permissions' => $permissions]);
    }

    public function setStatus($userId)
    {
        $admin = $this->adminId();
        if (!$admin) {
            return $this->failForbidden('Administrator access required.');
        }

        $data = $this->request->getJSON(true) ?? [];
        $requested = (string) ($data['status'] ?? '');
        if (!in_array($requested, ['active', 'suspended'], true)) {
            return $this->failValidationErrors('Status must be active or suspended.');
        }

        $db = db_connect();
        $staff = $db->table('staff_members')->where('user_id', (int) $userId)->get()->getRowArray();
        if (!$staff) {
            return $this->failNotFound('Staff member not found.');
        }

        $db->transBegin();
        $db->table('staff_members')->where('user_id', (int) $userId)->update(['status' => $requested]);
        if ($requested === 'suspended') {
            $db->table('api_tokens')->where('user_id', (int) $userId)->delete();
        }
        $db->table('audit_logs')->insert([
            'actor_user_id' => $admin,
            'action' => 'staff.status.' . $requested,
            'entity_type' => 'staff_member',
            'entity_id' => (int) $userId,
        ]);
        if ($db->transStatus() === false) {
            $db->transRollback();
            return $this->failServerError('Could not update staff status.');
        }
        $db->transCommit();

        return $this->respond(['success' => true, 'status' => $requested]);
    }

    public function deleteStaff($userId)
    {
        $admin = $this->adminId();
        if (!$admin) {
            return $this->failForbidden('Administrator access required.');
        }
        if ((int) $userId === $admin) {
            return $this->failValidationErrors('You cannot remove your own administrator account.');
        }

        $db = db_connect();
        $staff = $db->table('staff_members')->where('user_id', (int) $userId)->get()->getRowArray();
        if (!$staff) {
            return $this->failNotFound('Staff member not found.');
        }

        $db->transBegin();
        $db->table('api_tokens')->where('user_id', (int) $userId)->delete();
        $db->table('staff_permissions')->where('staff_user_id', (int) $userId)->delete();
        $db->table('staff_members')->where('user_id', (int) $userId)->delete();
        $db->table('users')->where('id', (int) $userId)->where('role', 'staff')->update(['role' => 'player']);
        $db->table('audit_logs')->insert([
            'actor_user_id' => $admin,
            'action' => 'staff.remove',
            'entity_type' => 'staff_member',
            'entity_id' => (int) $userId,
        ]);
        if ($db->transStatus() === false) {
            $db->transRollback();
            return $this->failServerError('Could not remove staff access.');
        }
        $db->transCommit();

        return $this->respond(['success' => true, 'status' => 'removed']);
    }
}
