import { useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMonthlyDepositReport from '@/actions/loadMonthlyDepositReport';
import loadMonthlyDepositReportSummary from '@/actions/loadMonthlyDepositReportSummary';
import loadMonthlyDepositReportExport from '@/actions/loadMonthlyDepositReportExport';
import AdminPagination from '@/app/components/AdminPagination';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { toast } from 'sonner';
import { Download } from 'lucide-react';

type MonthlyDepositRow = {
  player_id: number;
  username: string;
  user_email: string;
  deposit_count: number;
  total_deposited: number;
  total_manual_upi: number;
  total_gateway: number;
  last_deposit_at: string;
  total_count: number;
};

type MonthlySummary = {
  depositor_count: number;
  deposit_count: number;
  total_deposited: number;
  total_manual_upi: number;
  total_gateway: number;
};

type ExportRow = {
  username: string;
  user_email: string;
  deposit_count: number;
  total_deposited: number;
  total_manual_upi: number;
  total_gateway: number;
  last_deposit_at: string;
};

function currentMonthValue(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function toCsv(rows: ExportRow[]): string {
  const header = ['Username', 'Email', 'Deposit Count', 'Total Deposited', 'Manual UPI', 'Gateway', 'Last Deposit'];
  const lines = rows.map(r =>
    [r.username, r.user_email, r.deposit_count, r.total_deposited, r.total_manual_upi, r.total_gateway, r.last_deposit_at]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}

const PAGE_SIZE = 10;

export default function MonthlyDepositReportTab() {
  const [reportMonth, setReportMonth] = useState(currentMonthValue());
  const [page, setPage] = useState(1);
  const monthStart = `${reportMonth}-01`;

  const [reportRows, reportLoading]: [MonthlyDepositRow[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMonthlyDepositReport,
    [],
    { monthStart, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE },
  );
  const [summaryRows]: [MonthlySummary[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadMonthlyDepositReportSummary,
    [],
    { monthStart },
  );
  const [runExport, exporting] = useMutateAction(loadMonthlyDepositReportExport);

  const totalCount = Number(reportRows?.[0]?.total_count ?? 0);
  const summary = summaryRows?.[0];

  const handleExport = async () => {
    try {
      const rows = (await runExport({ monthStart })) as unknown as ExportRow[];
      const csv = toCsv(rows ?? []);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `deposit-report-${reportMonth}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to export report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Input
          type="month"
          value={reportMonth}
          onChange={e => {
            setReportMonth(e.target.value);
            setPage(1);
          }}
          className="w-44"
        />
        <Button variant="outline" size="sm" disabled={exporting} onClick={handleExport}>
          <Download className="mr-1.5 h-4 w-4" /> {exporting ? 'Exporting...' : 'Export CSV'}
        </Button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Total Deposited</p>
              <p className="text-lg font-bold">{formatCurrency(summary.total_deposited)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Depositors</p>
              <p className="text-lg font-bold">{summary.depositor_count}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Manual UPI</p>
              <p className="text-lg font-bold">{formatCurrency(summary.total_manual_upi)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground">Gateway</p>
              <p className="text-lg font-bold">{formatCurrency(summary.total_gateway)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {reportLoading && <p className="p-6 text-sm text-muted-foreground">Loading report...</p>}
          {(reportRows ?? []).map(r => (
            <div key={r.player_id} className="flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {r.username} <span className="font-normal text-muted-foreground">({r.user_email})</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {r.deposit_count} deposit{Number(r.deposit_count) === 1 ? '' : 's'} &middot; Manual UPI:{' '}
                  {formatCurrency(r.total_manual_upi)} &middot; Gateway: {formatCurrency(r.total_gateway)} &middot; Last:{' '}
                  {formatDate(r.last_deposit_at)}
                </p>
              </div>
              <p className="text-base font-bold">{formatCurrency(r.total_deposited)}</p>
            </div>
          ))}
          {reportRows?.length === 0 && !reportLoading && (
            <p className="p-6 text-sm text-muted-foreground">No approved deposits found for this month.</p>
          )}
        </CardContent>
      </Card>

      <AdminPagination page={page} pageSize={PAGE_SIZE} totalCount={totalCount} onPageChange={setPage} />
    </div>
  );
}
