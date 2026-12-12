import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import updateDepositModeSetting from '@/actions/updateDepositModeSetting';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { DepositModeSetting } from '@/app/lib/types';

export default function DepositModeCard() {
  const [rows, loading, , refresh]: [DepositModeSetting[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadDepositModeSetting, [], {});
  const [updateMode, saving] = useMutateAction(updateDepositModeSetting);
  const setting = rows?.[0] ?? null;
  const gatewayEnabled = setting?.deposit_mode === 'gateway';

  const toggle = async (enabled: boolean) => {
    try {
      await updateMode({ id: setting?.id ?? 'deposit_mode', depositMode: enabled ? 'gateway' : 'manual_upi' });
      await refresh();
      toast.success(enabled ? 'ZapUPI deposits enabled.' : 'Manual UPI deposits enabled.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update deposit method.');
      await refresh();
    }
  };

  return (
    <Card className="mb-4 border-none bg-muted/50">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-3 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium text-foreground">Player Deposit Method</p>
            <p className="text-xs">
              {gatewayEnabled
                ? 'ZapUPI checkout is selected. Wallet credit happens only after the server confirms the payment with ZapUPI Order Status.'
                : 'Manual UPI is selected. Players submit their UTR and the admin verifies the payment before wallet credit.'}
            </p>
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              Automatic withdrawals are off. All player withdrawals stay manual and require an admin to send the transfer separately.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{gatewayEnabled ? 'ZapUPI' : 'Manual UPI'}</span>
          <Switch checked={gatewayEnabled} disabled={loading || saving || !setting} onCheckedChange={toggle} />
        </div>
      </CardContent>
    </Card>
  );
}
