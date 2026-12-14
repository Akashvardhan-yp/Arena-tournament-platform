import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ShieldCheck, UserPlus, Trash2, RefreshCw, Ban, RotateCcw } from 'lucide-react';
import { db } from '@/firebase/config';
import { useUser } from '@arena/firebase-data';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

const PERMISSIONS = [
  { id: 'dashboard', label: 'Dashboard', detail: 'View a staff dashboard and assigned sections.' },
  { id: 'games', label: 'Games', detail: 'Manage games and game modes.' },
  { id: 'tournaments', label: 'Tournaments', detail: 'Manage tournaments, registrations and match results.' },
  { id: 'tournament_schedules', label: 'Tournament schedules', detail: 'Manage tournament schedules and runs.' },
  { id: 'users', label: 'Users', detail: 'Review and manage player accounts.' },
  { id: 'wallet_approvals', label: 'Wallet approvals', detail: 'Review deposit, withdrawal and reward requests.' },
  { id: 'community', label: 'Community', detail: 'Manage community posts, polls and giveaways.' },
] as const;

type StaffMember = { uid: string; email: string; player_id?: number; permissions: string[]; active: boolean };

export default function AdminStaff() {
  const user = useUser();
  const [email, setEmail] = useState('');
  const [permissions, setPermissions] = useState<string[]>(['dashboard']);
  const [members, setMembers] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'staff_members'));
      setMembers(snapshot.docs.map(item => ({ uid: item.id, ...(item.data() as Omit<StaffMember, 'uid'>) })));
    } catch (error: any) {
      toast.error(error?.message || 'Could not load staff members.');
    } finally { setLoading(false); }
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
      const profiles = await getDocs(query(collection(db, 'player_profiles'), where('user_email', '==', normalizedEmail)));
      const profile = profiles.docs.find(item => typeof item.data().uid === 'string' && item.data().uid.length > 0);
      if (!profile) throw new Error('No registered Arena League account was found for this email. Ask the person to create an account first.');
      const uid = String(profile.data().uid);
      const record: StaffMember = {
        uid, email: normalizedEmail, player_id: Number(profile.data().id),
        permissions, active: true,
      };
      await setDoc(doc(db, 'staff_members', uid), {
        ...record, updated_at: serverTimestamp(), updated_by: user?.uid || null,
      });
      setEmail('');
      setPermissions(['dashboard']);
      toast.success('Staff access saved.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not save staff access.');
    } finally { setSaving(false); }
  };

  const setStaffActive = async (member: StaffMember, active: boolean) => {
    setUpdatingUid(member.uid);
    try {
      await updateDoc(doc(db, 'staff_members', member.uid), {
        active, updated_at: serverTimestamp(), updated_by: user?.uid || null,
        ...(active ? { reactivated_at: serverTimestamp() } : { suspended_at: serverTimestamp() }),
      });
      toast.success(active ? 'Staff access reactivated.' : 'Staff access suspended.');
      await load();
    } catch (error: any) {
      toast.error(error?.message || 'Could not update staff access.');
    } finally { setUpdatingUid(null); }
  };

  const removeStaff = async (member: StaffMember) => {
    if (!window.confirm(`Permanently remove staff access for ${member.email}?`)) return;
    try {
      await deleteDoc(doc(db, 'staff_members', member.uid));
      toast.success('Staff access removed.');
      await load();
    } catch (error: any) { toast.error(error?.message || 'Could not remove staff access.'); }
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
          {members.map(member => (
            <Card key={member.uid}><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-all font-medium">{member.email}</p>
                  <Badge variant={member.active ? 'default' : 'destructive'}>{member.active ? 'Active' : 'Suspended'}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Player ID: {member.player_id ?? '—'}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(member.permissions || []).map(permission => {
                    const label = PERMISSIONS.find(item => item.id === permission)?.label ?? permission;
                    return <span key={permission} className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary">{label}</span>;
                  })}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {member.active ? (
                  <Button size="sm" variant="outline" disabled={updatingUid === member.uid} onClick={() => void setStaffActive(member, false)}><Ban className="mr-2 h-4 w-4" /> Suspend</Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={updatingUid === member.uid} onClick={() => void setStaffActive(member, true)}><RotateCcw className="mr-2 h-4 w-4" /> Reactivate</Button>
                )}
                <Button size="sm" variant="destructive" onClick={() => void removeStaff(member)}><Trash2 className="mr-2 h-4 w-4" /> Remove</Button>
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
      <p className="mt-5 text-xs text-muted-foreground">Staff must sign in with the same verified email they registered with. Suspended staff keep their record but all assigned access is disabled until an admin reactivates them.</p>
    </div>
  );
}
