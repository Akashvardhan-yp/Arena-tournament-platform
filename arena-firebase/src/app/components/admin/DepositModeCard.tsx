import { useLoadAction } from '@arena/firebase-data';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { ShieldCheck } from 'lucide-react';
import type { DepositModeSetting } from '@/app/lib/types';

export default function DepositModeCard() {
  const [rows, loading]: [DepositModeSetting[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadDepositModeSetting, [], {});
  const setting = rows?.[0] ?? null;

  return (
    <Card className="mb-4 border-none bg-muted/50">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-3 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium text-foreground">Deposit Method — Manual UPI only</p>
            <p className="text-xs">
              Players submit a UPI ID and UTR. The admin must verify the actual payment before the wallet is credited.
              Automatic gateway checkout remains disabled until a secure provider checkout and verified webhook are deployed.
            </p>
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              Do not accept real deposits until the secure deposit service is deployed and tested.
            </p>
          </div>
        </div>
        <Switch checked={setting?.deposit_mode === 'manual_upi' || !setting} disabled={loading || true} />
      </CardContent>
    </Card>
  );
}
