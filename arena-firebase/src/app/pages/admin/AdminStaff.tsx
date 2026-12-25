import { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, RefreshCw, Ban, RotateCcw } from 'lucide-react';
import { apiRequest } from '@/firebase/phpApi';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

// These keys intentionally match the server-side permission registry exactly.
const PERMISSIONS = [
  { id: 'dashboard', label: 'Dashboard', detail: 'View dashboard metrics.' },
  { id: 'game', label: 'Games', detail: 'Manage games and game modes.' },
  { id: 'tournament', label: 'Tournaments', detail: 'Manage tournaments, registrations and match results.' },
  { id: 'tournament_schedule', label: 'Tournament schedules', detail: 'Manage tournament schedules and runs.' },
  { id: 'users', label: 'Users', detail: 'Review and manage player accounts.' },
  { id: 'wallet_approvals', label: 'Wallet approvals', detail: 'Review deposit, withdrawal and reward requests.' },
  { id: 'community', label: 'Community', detail: 'Manage community posts, polls and giveaways.' },
  { id: 'website_management', label: 'Website management', detail: 'Manage public website content and settings.' },
  { id: 'support', label: 'Support', detail: 'Review and respond to player support conversations.' },
  { id: 'partner_program', label: 'Partner program', detail: 'Review partner applications and membership.' },
  { id: 'video_hub', label: 'Video hub', detail: 'Review creator and partner video submissions.' },
] as const;

type StaffMember = {
  user_id: number;
  email: string;
  username?: string | null;
  permissions: string[];
  status: 'active' | 'suspended';
  created_at?: string;
};

const normalizeStaff = (row: any): StaffMember => ({
  user_id: Number(row.user_id),
  email: String(row.email || ''),
  username: row.username ?? null,
  status: row.status === 'suspended' ? 'suspended' : 'active',
  created_at: row.created_at,
  permissions: Array.isArray(row.permissions)
    ? row.permissions.map((item: any) => typeof item === 'string' ? item : item?.permission_key).filter(Boolean)
    : [],
});

export default function AdminStaff() {
  const [email, setEmail] = useState('');
  const [permissions, setPermissions] = useState<string[]>(['dashboard']);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingPermissions, setEditingPermissions] = useState<string[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const response = await apiRequest<{ staff?: any[] }>('admin/staff');
      setMembers((response.staff || []).map(normalizeStaff));
    } catch (error: any) {
      toast.error(error?.message || 'Could not load staff members.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const toggle = (id: string) => setPermissions(current =>
    current.includes(id) ? current.filter(value => value !== id) : [...current, id],
  );

  const addStaff = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || permissions.length === 0) {
      toast.error('Enter the staff member email and choose at least one permission.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('admin/staff', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, permissions }),
      });
      setEmail('');
      setPermissions(['dashboard']);
      toast.success('Staff access saved.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not save staff access.');
    } finally {
      setSaving(false);
    }
  };

  const setStaffActive = async (member: StaffMember, active: boolean) => {
    setUpdatingId(member.user_id);
    try {
      await apiRequest('admin/staff/' + member.user_id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: active ? 'active' : 'suspended' }),
      });
      toast.success(active ? 'Staff access reactivated.' : 'Staff access suspended.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not update staff access.');
    } finally {
      setUpdatingId(null);
    }
  };

  const beginEditPermissions = (member: StaffMember) => {
    setEditingId(member.user_id);
    setEditingPermissions([...member.permissions]);
  };

  const savePermissions = async (member: StaffMember) => {
    if (editingPermissions.length === 0) {
      toast.error('Choose at least one permission.');
      return;
    }
    setUpdatingId(member.user_id);
    try {
      await apiRequest('admin/staff/' + member.user_id + '/permissions', {
        method: 'PUT',
        body: JSON.stringify({ permissions: editingPermissions }),
      });
      setEditingId(null);
      setEditingPermissions([]);
      toast.success('Staff permissions updated. The staff member must sign in again.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not update staff permissions.');
    } finally {
      setUpdatingId(null);
    }
  };

  const removeStaff = async (member: StaffMember) => {
    if (!window.confirm('Permanently remove staff access for ' + member.email + '?')) return;
    setUpdatingId(member.user_id);
    try {
      await apiRequest('admin/staff/' + member.user_id, { method: 'DELETE' });
      toast.success('Staff access removed.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not remove staff access.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl p-3 sm:p-4 md:p-8">
      <PageHeader title="Staff Management" description="Add staff, assign limited permissions, suspend or reactivate access, and review the complete staff list. Only the owner/admin can manage staff." />
      <Card className="mb-6">
        <CardContent className="space-y-4 p-5">
          <div className="flex items-center gap-2 font-semibold"><UserPlus className="h-5 w-5" /> Add staff member</div>
          <Input type="email" autoComplete="off" placeholder="Staff member's registered email" value={email} onChange={event => setEmail(event.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            {PERMISSIONS.map(permission => (
              <label key={permission.id} className="flex cursor-pointer items-start gap-3 rounded-lg border p-3">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-fuchsia-600" checked={permissions.includes(permission.id)} onChange={() => toggle(permission.id)} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{permission.label}</span>
                  <span className="block text-xs text-muted-foreground">{permission.detail}</span>
                </span>
              </label>
            ))}
          </div>
          <Button disabled={saving || !email.trim() || permissions.length === 0} onClick={addStaff}>
            <ShieldCheck className="mr-2 h-4 w-4" /> {saving ? 'Saving…' : 'Save staff permissions'}
          </Button>
        </CardContent>
      </Card>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Staff list</h2>
          <p className="text-xs text-muted-foreground">{members.length} staff account(s)</p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
      </div>
      {loading ? <p className="text-sm text-muted-foreground">Loading staff…</p> : members.length === 0 ? (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">No staff members have been added yet.</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {members.map(member => {
            const active = member.status === 'active';
            const busy = updatingId === member.user_id;
            return (
              <Card key={member.user_id}><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-all font-medium">{member.email}</p>
                    <Badge variant={active ? 'default' : 'destructive'}>{active ? 'Active' : 'Suspended'}</Badge>
                  </div>
                  {member.username && <p className="mt-1 text-xs text-muted-foreground">Username: {member.username}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">User ID: {member.user_id}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {member.permissions.map(permission => {
                      const label = PERMISSIONS.find(item => item.id === permission)?.label ?? permission;
                      return <span key={permission} className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">{label}</span>;
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => beginEditPermissions(member)}>Edit access</Button>
                  {active ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void setStaffActive(member, false)}><Ban className="mr-2 h-4 w-4" /> Suspend</Button>
                  ) : (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void setStaffActive(member, true)}><RotateCcw className="mr-2 h-4 w-4" /> Reactivate</Button>
                  )}
                  <Button size="sm" variant="destructive" disabled={busy} onClick={() => void removeStaff(member)}><Trash2 className="mr-2 h-4 w-4" /> Remove</Button>
                </div>
                {editingId === member.user_id && (
                  <div className="w-full rounded-lg border p-3">
                    <p className="mb-3 text-sm font-medium">Update permissions for {member.email}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {PERMISSIONS.map(permission => (
                        <label key={permission.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-fuchsia-600"
                            checked={editingPermissions.includes(permission.id)}
                            onChange={() => setEditingPermissions(current =>
                              current.includes(permission.id)
                                ? current.filter(value => value !== permission.id)
                                : [...current, permission.id],
                            )}
                          />
                          {permission.label}
                        </label>
                      ))}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" disabled={busy || editingPermissions.length === 0} onClick={() => void savePermissions(member)}>Save permissions</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditingId(null); setEditingPermissions([]); }}>Cancel</Button>
                    </div>
                  </div>
                )}
              </CardContent></Card>
            );
          })}
        </div>
      )}
      <p className="mt-5 text-xs text-muted-foreground">Staff must sign in with the same verified email they registered with. Suspended staff sessions are revoked and all assigned access is disabled until an admin reactivates them.</p>
    </div>
  );
}
