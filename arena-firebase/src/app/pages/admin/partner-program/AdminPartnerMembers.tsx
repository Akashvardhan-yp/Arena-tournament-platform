import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadActivePartnerProgramMembers from '@/actions/loadActivePartnerProgramMembers';
import suspendPartner from '@/actions/suspendPartner';
import reactivatePartner from '@/actions/reactivatePartner';
import AdminPagination from '@/app/components/AdminPagination';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { initials } from '@/app/lib/format';
import { toast } from 'sonner';
import { Search, Ban, RotateCcw } from 'lucide-react';
import type { PartnerProgramMember } from '@/app/lib/types';

const PAGE_SIZE = 10;

export default function AdminPartnerMembers() {
  const [status, setStatus] = useState('active');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<PartnerProgramMember | null>(null);
  const [reason, setReason] = useState('');

  const [members, loading, , refresh]: [PartnerProgramMember[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadActivePartnerProgramMembers, [], {
      status: status === 'all' ? null : status,
      search: search.trim() || null,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

  const [suspend, suspending] = useMutateAction(suspendPartner);
  const [reactivate, reactivating] = useMutateAction(reactivatePartner);
  const totalCount = Number(members?.[0]?.total_count ?? 0);

  const openDialog = (m: PartnerProgramMember) => {
    setTarget(m);
    setReason('');
  };

  const confirmAction = async () => {
    if (!target) return;
    try {
      if (target.partner_status === 'active') {
        await suspend({ playerId: target.player_id, reason: reason.trim() || null });
        toast.success(`${target.username} suspended from the Partner Program.`);
      } else {
        await reactivate({ playerId: target.player_id, reason: reason.trim() || null });
        toast.success(`${target.username} reactivated.`);
      }
      refresh();
    } catch {
      toast.error('Failed to update partner status.');
    } finally {
      setTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative max-w-xs flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by username..."
            className="pl-8"
          />
        </div>
        <Select
          value={status}
          onValueChange={v => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active partners</SelectItem>
            <SelectItem value="suspended">Suspended partners</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading partners...</p>}
      {!loading && (members ?? []).length === 0 && <p className="text-sm text-muted-foreground">No partners found.</p>}

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {(members ?? []).map(m => (
            <div key={m.player_id} className="flex flex-wrap items-center gap-3 p-4">
              <Avatar className="h-9 w-9">
                <AvatarFallback>{initials(m.username)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{m.username}</p>
                <p className="truncate text-xs text-muted-foreground">{m.user_email}</p>
              </div>
              <span
                className={
                  m.partner_status === 'active'
                    ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700'
                    : 'rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700'
                }
              >
                {m.partner_status === 'active' ? 'Active' : 'Suspended'}
              </span>
              {m.partner_status === 'active' ? (
                <Button size="sm" variant="destructive" disabled={suspending} onClick={() => openDialog(m)}>
                  <Ban className="mr-1.5 h-4 w-4" /> Suspend
                </Button>
              ) : (
                <Button size="sm" disabled={reactivating} onClick={() => openDialog(m)}>
                  <RotateCcw className="mr-1.5 h-4 w-4" /> Reactivate
                </Button>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <AdminPagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />

      <AlertDialog open={!!target} onOpenChange={o => !o && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {target?.partner_status === 'active' ? `Suspend ${target?.username}?` : `Reactivate ${target?.username}?`}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              {target?.partner_status === 'active'
                ? 'This removes their upload access and partner badge immediately. They will be notified.'
                : 'This restores upload access and the partner badge without a new application.'}
            </p>
            <Textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Optional reason / note" rows={3} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmAction}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
