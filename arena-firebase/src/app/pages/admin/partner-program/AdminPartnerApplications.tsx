import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadPartnerProgramApplications from '@/actions/loadPartnerProgramApplications';
import reviewPartnerProgramApplication from '@/actions/reviewPartnerProgramApplication';
import StatusBadge from '@/app/components/StatusBadge';
import AdminPagination from '@/app/components/AdminPagination';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDateTime } from '@/app/lib/format';
import { toast } from 'sonner';
import { Search, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import type { PartnerProgramApplication } from '@/app/lib/types';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

const PAGE_SIZE = 10;

export default function AdminPartnerApplications() {
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const [applications, loading, , refresh]: [PartnerProgramApplication[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadPartnerProgramApplications, [], {
      status: status === 'all' ? null : status,
      search: search.trim() || null,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    });

  const [review, reviewing] = useMutateAction(reviewPartnerProgramApplication);
  const totalCount = Number(applications?.[0]?.total_count ?? 0);

  const handleReview = async (id: number, newStatus: 'approved' | 'rejected') => {
    try {
      await review({ id, status: newStatus, reviewNote: notes[id]?.trim() || null });
      toast.success(newStatus === 'approved' ? 'Application approved.' : 'Application rejected.');
      refresh();
    } catch {
      toast.error('Failed to update application.');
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
            {STATUS_OPTIONS.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading applications...</p>}
      {!loading && (applications ?? []).length === 0 && <p className="text-sm text-muted-foreground">No applications found.</p>}

      <div className="space-y-4">
        {(applications ?? []).map(a => (
          <Card key={a.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {a.channel_name} <span className="font-normal text-muted-foreground">by {a.username}</span>
                </CardTitle>
                <StatusBadge status={a.status} />
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {a.platform_links && (
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <ExternalLink className="h-3.5 w-3.5" /> {a.platform_links}
                </p>
              )}
              {a.audience_size && (
                <p>
                  <span className="text-muted-foreground">Audience:</span> {a.audience_size}
                </p>
              )}
              <p className="whitespace-pre-wrap">{a.pitch}</p>
              <p className="text-xs text-muted-foreground">
                Submitted {formatDateTime(a.created_at)} &middot; Accepted terms v{a.terms_version_accepted}
              </p>

              {a.status !== 'pending' && a.review_note && (
                <p className="rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground">Note: {a.review_note}</p>
              )}

              {a.status === 'pending' && (
                <div className="space-y-2 border-t border-border pt-3">
                  <Textarea
                    value={notes[a.id] ?? ''}
                    onChange={e => setNotes(prev => ({ ...prev, [a.id]: e.target.value }))}
                    placeholder="Optional note for the applicant"
                    rows={2}
                  />
                  <div className="flex gap-2">
                    <Button size="sm" disabled={reviewing} onClick={() => handleReview(a.id, 'approved')}>
                      <CheckCircle2 className="mr-1.5 h-4 w-4" /> Approve
                    </Button>
                    <Button size="sm" variant="destructive" disabled={reviewing} onClick={() => handleReview(a.id, 'rejected')}>
                      <XCircle className="mr-1.5 h-4 w-4" /> Reject
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <AdminPagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />
    </div>
  );
}
