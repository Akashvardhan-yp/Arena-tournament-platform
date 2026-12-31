import { useEffect, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPlayers from '@/actions/loadAllPlayers';
import updatePlayerStatus from '@/actions/updatePlayerStatus';
import PageHeader from '@/app/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/app/components/StatusBadge';
import { initials } from '@/app/lib/format';
import { Search } from 'lucide-react';
import AdminPagination from '@/app/components/AdminPagination';
import { toast } from 'sonner';
import type { PlayerProfile } from '@/app/lib/types';

const PAGE_SIZE = 15;

export default function AdminUsers() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const [players, loading, error, refresh]: [PlayerProfile[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllPlayers,
    [],
    { search: debouncedSearch, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
  );
  const totalCount = Number((players as any)?.total_count ?? players?.[0]?.total_count ?? 0);
  const [updateStatus, updating] = useMutateAction(updatePlayerStatus);

  const handleToggleStatus = async (p: PlayerProfile) => {
    const newStatus = p.status === 'active' ? 'suspended' : 'active';
    try {
      await updateStatus({ id: p.id, status: newStatus });
      toast.success(`Player ${newStatus === 'active' ? 'activated' : 'suspended'}.`);
      refresh();
    } catch {
      toast.error('Failed to update player status.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader title="User Management" description="View and manage player accounts." />

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search by username or email..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {loading && <p className="p-6 text-sm text-muted-foreground">Loading players...</p>}
          {!loading && error && <p className="p-6 text-sm text-destructive">Failed to load players. Please try again.</p>}
          {!loading &&
            !error &&
            (players ?? []).map(p => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 p-4">
                <Avatar className="h-9 w-9">
                  <AvatarFallback className="bg-primary/10 text-primary">{initials(p.username)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.username}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.user_email}</p>
                </div>
                <div className="hidden text-right text-xs text-muted-foreground sm:block">
                  <p>{p.points} pts</p>
                  <p>
                    {p.total_wins}W / {p.total_matches}M
                  </p>
                </div>
                <StatusBadge status={p.status === 'active' ? 'live' : 'cancelled'} />
                <Button variant="outline" size="sm" disabled={updating} onClick={() => handleToggleStatus(p)}>
                  {p.status === 'active' ? 'Suspend' : 'Activate'}
                </Button>
              </div>
            ))}
          {!loading && !error && players?.length === 0 && <p className="p-6 text-sm text-muted-foreground">No players found.</p>}
        </CardContent>
      </Card>

      <AdminPagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />
    </div>
  );
}
