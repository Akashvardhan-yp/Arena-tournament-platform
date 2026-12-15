import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadDepositModeSetting from '@/actions/loadDepositModeSetting';
import updateDepositModeSetting from '@/actions/updateDepositModeSetting';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { DepositModeSetting } from '@/app/lib/types';

export default function DepositModeCard() {
  const [rows, loading, , refresh]: [DepositModeSetting[], boolean, Error | null, () => Promise<void>] =
    useLoadAction(loadDepositModeSetting, [], {});
  const [updateMode, saving] = useMutateAction(updateDepositModeSetting);
  const setting = rows?.[0] ?? null;
  const mode = setting?.deposit_mode ?? 'manual_upi';

  const changeMode = async (nextMode: string) => {
    try {
      await updateMode({ id: setting?.id ?? 'deposit_mode', depositMode: nextMode });
      await refresh();
      toast.success(nextMode === 'disabled' ? 'Player deposits disabled.' : nextMode === 'both' ? 'Manual UPI and ZapUPI deposits enabled.' : nextMode === 'gateway' ? 'ZapUPI deposits enabled.' : 'Manual UPI deposits enabled.');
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
            <p className="font-medium text-foreground">Player Deposit Methods</p>
            <p className="text-xs">
              {mode === 'disabled'
                ? 'Player deposits are turned off. Select a method only after the UPI account or gateway is configured and verified.'
                : mode === 'both'
                  ? 'Players can choose Manual UPI or ZapUPI at deposit time. Gateway deposits are credited only after server-side ZapUPI Order Status verification.'
                  : mode === 'gateway'
                    ? 'Players use ZapUPI checkout. Wallet credit occurs only after server-side payment verification.'
                    : 'Players use Manual UPI. The admin verifies the UTR and actual bank credit before approving.'}
            </p>
            <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              Withdrawals are manual only. Admins must send the transfer separately before approving a withdrawal request.
            </p>
          </div>
        </div>
        <Select value={mode} onValueChange={changeMode} disabled={loading || saving || !setting}>
          <SelectTrigger className="w-52">
            <SelectValue placeholder="Choose deposit method" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="disabled">Disabled</SelectItem>
            <SelectItem value="manual_upi">Manual UPI only</SelectItem>
            <SelectItem value="gateway">ZapUPI only</SelectItem>
            <SelectItem value="both">Manual UPI + ZapUPI</SelectItem>
          </SelectContent>
        </Select>
      </CardContent>
    </Card>
  );
}
