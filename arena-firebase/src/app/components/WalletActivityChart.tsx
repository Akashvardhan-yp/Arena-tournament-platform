import { AreaChart, Area, XAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/app/lib/format';

interface DailyActivityRow {
  day: string;
  total_amount: number | string;
}

interface WalletActivityChartProps {
  data: DailyActivityRow[];
  loading: boolean;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function WalletActivityChart({ data, loading }: WalletActivityChartProps) {
  const chartData = (data ?? []).map(row => {
    const date = new Date(row.day);
    return {
      label: DAY_LABELS[date.getDay()],
      amount: Number(row.total_amount) || 0,
    };
  });

  return (
    <Card className="mb-6 overflow-hidden">
      <CardHeader className="pb-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">Daily Active Wallet</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        {loading ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading activity...</p>
        ) : (
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 8, bottom: 0, left: 8 }}>
                <defs>
                  <linearGradient id="walletActivityGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
                  dy={8}
                />
                <Tooltip
                  cursor={{ stroke: 'var(--border)' }}
                  contentStyle={{
                    background: 'var(--popover)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    color: 'var(--popover-foreground)',
                    fontSize: 12,
                  }}
                  formatter={(value: number) => [formatCurrency(value), 'Activity']}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  fill="url(#walletActivityGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
