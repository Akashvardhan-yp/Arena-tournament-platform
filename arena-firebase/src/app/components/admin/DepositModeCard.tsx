import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import updateDepositModeSetting from '@/actions/updateDepositModeSetting';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { DepositModeSetting } from '@/app/lib/types';

// Master switch deciding which deposit method players see and use:
// ON  = Manual UPI Approval - players pay via UPI and submit for admin review.
// OFF = Payment Gateway - existing automated instant-credit flow, unchanged.
export default function DepositModeCard() {
  const [rows, loading, , refresh]: [DepositModeSetting[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadDepositModeSetting, [], {});
  const [update, updating] = useMutateAction(updateDepositModeSetting);

  const setting = rows?.[0] ?? null;
  const isManualUpi = setting?.deposit_mode === 'manual_upi';

  const toggle = async (checked: boolean) => {
    if (!setting) return;
    try {
      await update({ id: setting.id, depositMode: checked ? 'manual_upi' : 'gateway' });
      toast.success(checked ? 'Players will now use Manual UPI Approval.' : 'Players will now use the Payment Gateway.');
      refresh();
    } catch {
      toast.error('Failed to update deposit method.');
    }
  };

  return (
    <Card className="mb-4 border-none bg-muted/50">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-start gap-3 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium text-foreground">Deposit Method</p>
            <p className="text-xs">
              {isManualUpi
                ? 'ON - Manual UPI Approval: players pay via UPI and submit for admin review before crediting.'
                : 'OFF - Payment Gateway: players use the automated gateway checkout with instant credit.'}
            </p>
          </div>
        </div>
        <Switch checked={isManualUpi} disabled={loading || updating || !setting} onCheckedChange={toggle} />
      </CardContent>
    </Card>
  );
}
