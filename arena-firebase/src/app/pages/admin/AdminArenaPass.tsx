import { useState } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadAllArenaPassPlans from '@/actions/loadAllArenaPassPlans';
import loadArenaPassSubscribers from '@/actions/loadArenaPassSubscribers';
import loadArenaPassCouponAudit from '@/actions/loadArenaPassCouponAudit';
import PageHeader from '@/app/components/PageHeader';
import AdminArenaPassPlan from '@/app/pages/admin/AdminArenaPassPlan';
import AdminArenaPassPerks from '@/app/pages/admin/AdminArenaPassPerks';
import AdminArenaPassDeals from '@/app/pages/admin/AdminArenaPassDeals';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency, formatDate } from '@/app/lib/format';
import { TIER_ORDER } from '@/app/lib/arenaPassTiers';
import type { ArenaPassPlan } from '@/app/lib/types';

export default function AdminArenaPass() {
  const [tiers, loading, error, refresh]: [ArenaPassPlan[], boolean, Error | null, () => Promise<void>] = useLoadAction(
    loadAllArenaPassPlans,
    [],
    {},
  );
  const sortedTiers = [...(tiers ?? [])].sort((a, b) => TIER_ORDER.indexOf(a.tier_key) - TIER_ORDER.indexOf(b.tier_key));

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <PageHeader
        title="Arena Pass"
        description="Manage all membership tiers, perks, partner deals, and members."
      />
      <Tabs defaultValue="plan">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="plan">Tiers & Pricing</TabsTrigger>
          <TabsTrigger value="perks">Perks</TabsTrigger>
          <TabsTrigger value="deals">Partner Deals</TabsTrigger>
          <TabsTrigger value="subscribers">Subscribers</TabsTrigger>
          <TabsTrigger value="coupons">Coupon Audit</TabsTrigger>
        </TabsList>
        <TabsContent value="plan" className="space-y-4">
          {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
          {error && (
            <Card><CardContent className="space-y-2 p-4 text-sm">
              <p className="font-medium">Could not load membership tiers.</p>
              <p className="text-muted-foreground">{error.message}</p>
              <Button size="sm" variant="outline" onClick={refresh}>Retry</Button>
            </CardContent></Card>
          )}
          {!loading && !error && sortedTiers.length === 0 && (
            <Card><CardContent className="p-4 text-sm text-muted-foreground">
              No tiers found. Create or activate an Arena Pass tier to make it available to players.
            </CardContent></Card>
          )}
          {sortedTiers.map(tier => (
            <AdminArenaPassPlan key={tier.id} plan={tier} onSaved={refresh} />
          ))}
        </TabsContent>
        <TabsContent value="perks">
          <AdminArenaPassPerks tiers={sortedTiers} />
        </TabsContent>
        <TabsContent value="deals">
          <AdminArenaPassDeals tiers={sortedTiers} />
        </TabsContent>
        <TabsContent value="subscribers">
          <SubscribersTab tiers={sortedTiers} />
        </TabsContent>
        <TabsContent value="coupons">
          <CouponsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SubscribersTab({ tiers }: { tiers: ArenaPassPlan[] }) {
  const [tierFilter, setTierFilter] = useState('all');
  const [rows, loading, error, refresh]: [
    {
      id: number;
      username: string;
      user_email: string;
      status: string;
      plan_name: string;
      is_legacy?: boolean;
      duration_key?: string | null;
      current_period_end: string | null;
      cancel_at_period_end?: boolean;
      total_count?: number;
    }[],
    boolean,
    Error | null,
    () => Promise<void>,
  ] = useLoadAction(
    loadArenaPassSubscribers,
    [],
    { search: null, tierKey: tierFilter === 'all' ? null : tierFilter },
  );

  return (
    <div className="space-y-3">
      <Select value={tierFilter} onValueChange={setTierFilter}>
        <SelectTrigger className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All tiers</SelectItem>
          {tiers.map(t => (
            <SelectItem key={t.id} value={t.tier_key}>
              {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {loading && <p className="text-sm text-muted-foreground">Loading subscribers...</p>}
      {error && <Card><CardContent className="space-y-2 p-4 text-sm"><p className="font-medium">Could not load subscribers.</p><p className="text-muted-foreground">{error.message}</p><Button size="sm" variant="outline" onClick={refresh}>Retry</Button></CardContent></Card>}
      {(rows ?? []).map(r => (
        <Card key={r.id}>
          <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <div className="min-w-[160px] flex-1">
              <p className="font-semibold">{r.username}</p>
              <p className="text-xs text-muted-foreground">{r.user_email}</p>
            </div>
            <Badge variant={r.status === 'active' ? 'default' : 'secondary'} className="capitalize">
              {r.status}
            </Badge>
            <Badge variant="secondary">{r.plan_name}</Badge>
            {r.is_legacy && <Badge variant="outline">Legacy</Badge>}
            <p className="text-xs text-muted-foreground">{r.duration_key?.replace('_', ' ')}</p>
            <p className="text-xs text-muted-foreground">Ends {formatDate(r.current_period_end)}</p>
            {r.cancel_at_period_end && <Badge variant="outline">Ending</Badge>}
          </CardContent>
        </Card>
      ))}
      {!loading && !error && (rows ?? []).length === 0 && <p className="text-sm text-muted-foreground">No subscribers yet.</p>}
    </div>
  );
}

function CouponsTab() {
  const [rows, loading, error, refresh]: [
    {
      id: number;
      code: string;
      username: string;
      value: number;
      tier_key?: string | null;
      status: string;
      used_tournament_title?: string | null;
    }[],
    boolean,
    Error | null,
    () => Promise<void>,
  ] = useLoadAction(
    loadArenaPassCouponAudit,
    [],
    {},
  );

  return (
    <div className="space-y-2">
      {loading && <p className="text-sm text-muted-foreground">Loading coupon audit...</p>}
      {error && <Card><CardContent className="space-y-2 p-4 text-sm"><p className="font-medium">Could not load coupon audit.</p><p className="text-muted-foreground">{error.message}</p><Button size="sm" variant="outline" onClick={refresh}>Retry</Button></CardContent></Card>}
      {(rows ?? []).map(r => (
        <Card key={r.id}>
          <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
            <div className="min-w-[160px] flex-1">
              <p className="font-semibold">{r.code}</p>
              <p className="text-xs text-muted-foreground">
                {r.username} · {formatCurrency(r.value)} off
              </p>
            </div>
            {r.tier_key && (
              <Badge variant="outline" className="capitalize">
                {r.tier_key}
              </Badge>
            )}
            <Badge variant={r.status === 'available' ? 'default' : r.status === 'used' ? 'secondary' : 'outline'} className="capitalize">
              {r.status}
            </Badge>
            {r.used_tournament_title && <p className="text-xs text-muted-foreground">Used on {r.used_tournament_title}</p>}
          </CardContent>
        </Card>
      ))}
      {!loading && !error && (rows ?? []).length === 0 && <p className="text-sm text-muted-foreground">No coupons issued yet.</p>}
    </div>
  );
}
