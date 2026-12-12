import { useMemo, useState } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadAllPaymentGatewaySettings from '@/actions/loadAllPaymentGatewaySettings';
import createPaymentGatewaySetting from '@/actions/createPaymentGatewaySetting';
import updatePaymentGatewaySetting from '@/actions/updatePaymentGatewaySetting';
import setPaymentGatewaySettingActive from '@/actions/setPaymentGatewaySettingActive';
import setPaymentGatewaySettingPrimary from '@/actions/setPaymentGatewaySettingPrimary';
import setPaymentGatewaySettingPrimaryPayout from '@/actions/setPaymentGatewaySettingPrimaryPayout';
import deletePaymentGatewaySetting from '@/actions/deletePaymentGatewaySetting';
import loadPaymentGatewayRotationSetting from '@/actions/loadPaymentGatewayRotationSetting';
import updatePaymentGatewayRotationSetting from '@/actions/updatePaymentGatewayRotationSetting';
import loadPayoutGatewayRotationSetting from '@/actions/loadPayoutGatewayRotationSetting';
import updatePayoutGatewayRotationSetting from '@/actions/updatePayoutGatewayRotationSetting';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDateTime } from '@/app/lib/format';
import { ArrowDownToLine, ArrowUpFromLine, CreditCard, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type {
  PaymentGatewayProvider,
  PaymentGatewayRotationSetting,
  PaymentGatewaySetting,
  PayoutGatewayRotationSetting,
} from '@/app/lib/types';

const PROVIDER_OPTIONS: { value: PaymentGatewayProvider; label: string }[] = [
  { value: 'razorpay', label: 'Razorpay' },
  { value: 'cashfree', label: 'Cashfree' },
  { value: 'stripe', label: 'Stripe' },
  { value: 'zapupi', label: 'ZapUPI' },
  { value: 'other', label: 'Other / Custom' },
];

const emptyGatewayForm = {
  id: 0,
  gatewayName: '',
  provider: 'razorpay' as PaymentGatewayProvider,
  apiKey: '',
  apiSecret: '',
  mode: 'test' as 'test' | 'live',
  sortOrder: 0,
  isPrimary: false,
  supportsDeposits: true,
  supportsPayouts: false,
  isPrimaryPayout: false,
  cfg: { create_order_url: '', request_template: '', auth_style: 'bearer', order_id_path_response: 'id', checkout_url_path: '', webhook_secret: '', signature_header: 'x-signature', order_id_path: '', status_path: '', success_value: '' } as Record<string, string>,
};

export default function AdminPaymentGateways() {
  const [gateways, gatewaysLoading, , refreshGateways]: [
    PaymentGatewaySetting[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadAllPaymentGatewaySettings, [], {});
  const [createGateway, creatingGateway] = useMutateAction(createPaymentGatewaySetting);
  const [updateGateway, updatingGateway] = useMutateAction(updatePaymentGatewaySetting);
  const [setGatewayActive] = useMutateAction(setPaymentGatewaySettingActive);
  const [setGatewayPrimary] = useMutateAction(setPaymentGatewaySettingPrimary);
  const [setGatewayPrimaryPayout] = useMutateAction(setPaymentGatewaySettingPrimaryPayout);
  const [removeGateway] = useMutateAction(deletePaymentGatewaySetting);

  const [rotationRows, rotationLoading, , refreshRotation]: [
    PaymentGatewayRotationSetting[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadPaymentGatewayRotationSetting, [], {});
  const [updateRotation, updatingRotation] = useMutateAction(updatePaymentGatewayRotationSetting);

  const [payoutRotationRows, payoutRotationLoading, , refreshPayoutRotation]: [
    PayoutGatewayRotationSetting[],
    boolean,
    Error | null,
    () => Promise<void>
  ] = useLoadAction(loadPayoutGatewayRotationSetting, [], {});
  const [updatePayoutRotation, updatingPayoutRotation] = useMutateAction(updatePayoutGatewayRotationSetting);

  const rotation = rotationRows?.[0] ?? null;
  const payoutRotation = payoutRotationRows?.[0] ?? null;

  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewayForm, setGatewayForm] = useState(emptyGatewayForm);
  const isGatewayEdit = gatewayForm.id > 0;
  const [gatewayToDelete, setGatewayToDelete] = useState<PaymentGatewaySetting | null>(null);

  const sortedGateways = useMemo(
    () => [...(gateways ?? [])].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
    [gateways],
  );
  const primaryGateway = sortedGateways.find(g => g.is_primary && g.is_active);
  const primaryPayoutGateway = sortedGateways.find(g => g.is_primary_payout && g.is_active);

  const openGatewayCreate = () => {
    setGatewayForm({ ...emptyGatewayForm, sortOrder: sortedGateways.length + 1 });
    setGatewayOpen(true);
  };

  const openGatewayEdit = (g: PaymentGatewaySetting) => {
    setGatewayForm({
      id: g.id,
      gatewayName: g.gateway_name,
      provider: g.provider ?? 'other',
      apiKey: g.api_key,
      apiSecret: g.api_secret ?? '',
      mode: g.mode === 'live' ? 'live' : 'test',
      sortOrder: g.sort_order,
      isPrimary: g.is_primary,
      supportsDeposits: g.supports_deposits,
      supportsPayouts: g.supports_payouts,
      isPrimaryPayout: g.is_primary_payout,
      cfg: { ...emptyGatewayForm.cfg, ...((g as any).extra_config ?? {}) },
    });
    setGatewayOpen(true);
  };

  const handleGatewaySave = async () => {
    if (!gatewayForm.gatewayName.trim()) {
      toast.error('Gateway name is required.');
      return;
    }
    if (!gatewayForm.apiKey.trim()) {
      toast.error('API key is required.');
      return;
    }
    if (!gatewayForm.supportsDeposits && !gatewayForm.supportsPayouts) {
      toast.error('Enable at least Deposits or Payouts for this gateway.');
      return;
    }
    const payload = {
      gatewayName: gatewayForm.gatewayName.trim(),
      provider: gatewayForm.provider,
      apiKey: gatewayForm.apiKey.trim(),
      apiSecret: gatewayForm.apiSecret.trim() || null,
      mode: gatewayForm.mode,
      sortOrder: gatewayForm.sortOrder,
      isPrimary: gatewayForm.isPrimary,
      supportsDeposits: gatewayForm.supportsDeposits,
      supportsPayouts: gatewayForm.supportsPayouts,
      isPrimaryPayout: gatewayForm.supportsPayouts ? gatewayForm.isPrimaryPayout : false,
      extraConfig: ['other', 'zapupi'].includes(gatewayForm.provider) ? gatewayForm.cfg : null,
    };
    try {
      if (isGatewayEdit) {
        await updateGateway({ id: gatewayForm.id, ...payload });
      } else {
        await createGateway(payload);
      }
      toast.success(isGatewayEdit ? 'Payment gateway updated.' : 'Payment gateway added.');
      setGatewayOpen(false);
      refreshGateways();
    } catch {
      toast.error('Failed to save payment gateway.');
    }
  };

  const toggleGatewayActive = async (g: PaymentGatewaySetting) => {
    try {
      await setGatewayActive({ id: g.id, isActive: !g.is_active });
      refreshGateways();
    } catch {
      toast.error('Failed to update status.');
    }
  };

  const makePrimary = async (g: PaymentGatewaySetting) => {
    try {
      await setGatewayPrimary({ id: g.id });
      toast.success(`${g.gateway_name} set as Primary (deposits).`);
      refreshGateways();
    } catch {
      toast.error('Failed to set primary gateway.');
    }
  };

  const makePrimaryPayout = async (g: PaymentGatewaySetting) => {
    try {
      await setGatewayPrimaryPayout({ id: g.id });
      toast.success(`${g.gateway_name} set as Primary Payout gateway.`);
      refreshGateways();
    } catch {
      toast.error('Failed to set primary payout gateway.');
    }
  };

  const toggleRotation = async (checked: boolean) => {
    if (!rotation) return;
    if (checked === false && !primaryGateway) {
      toast.error('Mark an active gateway key as Primary before turning rotation off.');
      return;
    }
    try {
      await updateRotation({ id: rotation.id, rotateUsage: checked });
      toast.success(checked ? 'Gateway keys will now rotate automatically.' : 'Only the Primary gateway key will be used.');
      refreshRotation();
    } catch {
      toast.error('Failed to update rotation setting.');
    }
  };

  const togglePayoutRotation = async (checked: boolean) => {
    if (!payoutRotation) return;
    if (checked === false && !primaryPayoutGateway) {
      toast.error('Mark an active payout-capable gateway as Primary Payout before turning rotation off.');
      return;
    }
    try {
      await updatePayoutRotation({ id: payoutRotation.id, rotateUsage: checked });
      toast.success(
        checked ? 'Payout-capable gateways will rotate automatically.' : 'Only the Primary Payout gateway will be used.',
      );
      refreshPayoutRotation();
    } catch {
      toast.error('Failed to update payout rotation setting.');
    }
  };

  const handleGatewayDelete = async () => {
    if (!gatewayToDelete) return;
    try {
      await removeGateway({ id: gatewayToDelete.id });
      toast.success('Payment gateway removed.');
      setGatewayToDelete(null);
      refreshGateways();
    } catch {
      toast.error('Failed to remove payment gateway.');
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Payment Gateways</h2>
          <p className="text-sm text-muted-foreground">
            Save provider configuration for Razorpay, Cashfree, Stripe, ZapUPI and custom gateways. These settings do not activate checkout by themselves:
            wallet credit remains disabled until a provider-specific checkout and signed webhook have been deployed and tested.
          </p>
        </div>
        <Button onClick={openGatewayCreate}>
          <Plus className="mr-2 h-4 w-4" /> Add Gateway
        </Button>
      </div>

      <div className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
        <p className="font-semibold">Gateway status: configuration only</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Do not switch to Live or tell players to pay through these gateways yet. Razorpay, Cashfree, Stripe and ZapUPI each need a tested checkout flow and verified webhook before any wallet can be credited.
        </p>
      </div>
      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        <Card className="border-none bg-muted/50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-start gap-3 text-sm text-muted-foreground">
              <ArrowDownToLine className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium text-foreground">Deposit rotation</p>
                <p className="text-xs">
                  {rotation?.rotate_usage
                    ? 'ON - deposit-capable gateways rotate automatically.'
                    : `OFF - only the Primary key is used${primaryGateway ? ` (${primaryGateway.gateway_name})` : ' (none set yet)'}.`}
                </p>
              </div>
            </div>
            <Switch
              checked={!!rotation?.rotate_usage}
              disabled={rotationLoading || updatingRotation || !rotation}
              onCheckedChange={toggleRotation}
            />
          </CardContent>
        </Card>
        <Card className="border-none bg-muted/50">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-start gap-3 text-sm text-muted-foreground">
              <ArrowUpFromLine className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-medium text-foreground">Payout rotation</p>
                <p className="text-xs">
                  {payoutRotation?.rotate_usage
                    ? 'ON - payout-capable gateways rotate automatically.'
                    : `OFF - only the Primary Payout gateway is used${primaryPayoutGateway ? ` (${primaryPayoutGateway.gateway_name})` : ' (none set yet)'}.`}
                </p>
              </div>
            </div>
            <Switch
              checked={!!payoutRotation?.rotate_usage}
              disabled={payoutRotationLoading || updatingPayoutRotation || !payoutRotation}
              onCheckedChange={togglePayoutRotation}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {gatewaysLoading && <p className="p-6 text-sm text-muted-foreground">Loading...</p>}
          {sortedGateways.map(g => (
            <div key={g.id} className="flex flex-wrap items-center gap-3 p-4">
              <CreditCard className="h-5 w-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                  {g.gateway_name}
                  <Badge variant="outline" className="capitalize">
                    {g.provider}
                  </Badge>
                  {g.is_primary && (
                    <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600">
                      <Star className="h-3 w-3 fill-current" /> Primary Deposit
                    </Badge>
                  )}
                  {g.is_primary_payout && (
                    <Badge variant="outline" className="gap-1 bg-violet-500/10 text-violet-600">
                      <Star className="h-3 w-3 fill-current" /> Primary Payout
                    </Badge>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Key: {g.api_key.length > 6 ? `${g.api_key.slice(0, 4)}••••${g.api_key.slice(-2)}` : '••••'}
                  &middot; Updated {formatDateTime(g.updated_at)}
                  {g.updated_by ? ` by ${g.updated_by}` : ''}
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {g.supports_deposits && (
                    <Badge variant="outline" className="bg-primary/10 text-primary">
                      Deposits
                    </Badge>
                  )}
                  {g.supports_payouts && (
                    <Badge variant="outline" className="bg-violet-500/10 text-violet-600">
                      Payouts
                    </Badge>
                  )}
                </div>
              </div>
              <Badge variant="outline" className="bg-primary/10 text-primary">
                {g.usage_count} used
              </Badge>
              <Badge variant="outline" className={g.mode === 'live' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}>
                {g.mode === 'live' ? 'Live' : 'Test'}
              </Badge>
              <div className="flex items-center gap-2">
                <Switch checked={g.is_active} onCheckedChange={() => toggleGatewayActive(g)} />
                <span className="text-xs text-muted-foreground">{g.is_active ? 'Active' : 'Inactive'}</span>
              </div>
              {g.supports_deposits && !g.is_primary && (
                <Button size="sm" variant="outline" disabled={!g.is_active} onClick={() => makePrimary(g)}>
                  <Star className="mr-1.5 h-3.5 w-3.5" /> Primary Deposit
                </Button>
              )}
              {g.supports_payouts && !g.is_primary_payout && (
                <Button size="sm" variant="outline" disabled={!g.is_active} onClick={() => makePrimaryPayout(g)}>
                  <Star className="mr-1.5 h-3.5 w-3.5" /> Primary Payout
                </Button>
              )}
              <Button size="icon" variant="outline" onClick={() => openGatewayEdit(g)}>
                <Pencil className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="outline" onClick={() => setGatewayToDelete(g)}>
                <Trash2 className="h-4 w-4 text-red-600" />
              </Button>
            </div>
          ))}
          {sortedGateways.length === 0 && !gatewaysLoading && (
            <p className="p-6 text-sm text-muted-foreground">
              No payment gateways configured yet. Add one to start routing deposits and/or payouts through it.
            </p>
          )}
        </CardContent>
      </Card>

      <Dialog open={gatewayOpen} onOpenChange={setGatewayOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isGatewayEdit ? 'Edit Payment Gateway' : 'Add Payment Gateway'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Provider *</Label>
              <Select
                value={gatewayForm.provider}
                onValueChange={v => setGatewayForm(f => ({ ...f, provider: v as PaymentGatewayProvider }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_OPTIONS.map(p => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Gateway Name *</Label>
              <Input
                value={gatewayForm.gatewayName}
                onChange={e => setGatewayForm(f => ({ ...f, gatewayName: e.target.value }))}
                placeholder="e.g. Razorpay - Primary Account"
              />
            </div>
            <div className="space-y-1.5">
              <Label>API Key *</Label>
              <Input
                value={gatewayForm.apiKey}
                onChange={e => setGatewayForm(f => ({ ...f, apiKey: e.target.value }))}
                placeholder="Public/API key"
              />
            </div>
            <div className="space-y-1.5">
              <Label>API Secret / Token</Label>
              <Input
                type="password"
                value={gatewayForm.apiSecret}
                onChange={e => setGatewayForm(f => ({ ...f, apiSecret: e.target.value }))}
                placeholder="Secret key or access token"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <Select
                value={gatewayForm.mode}
                onValueChange={v => setGatewayForm(f => ({ ...f, mode: v as 'test' | 'live' }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="test">Test</SelectItem>
                  <SelectItem value="live">Live</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {['other', 'zapupi'].includes(gatewayForm.provider) && (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">
                  {gatewayForm.provider === 'zapupi'
                    ? 'ZapUPI connection settings. Enter the API endpoint, authentication, response paths and webhook signature details supplied in your ZapUPI merchant dashboard. Do not enable Live until a real test payment and verified webhook have succeeded.'
                    : 'Any gateway with a REST "create order" API. Placeholders:'}  {'{{amount}} {{amount_paise}} {{order_ref}} {{email}} {{callback_url}} {{api_key}} {{api_secret}}'}
                </p>
                {([
                  ['create_order_url', 'Create-order URL', 'https://api.example.com/v1/orders'],
                  ['request_template', 'Request body (JSON)', '{"amount":{{amount}},"order_id":"{{order_ref}}"}'],
                  ['order_id_path_response', 'Order id path in response', 'id'],
                  ['checkout_url_path', 'Checkout URL path in response (optional)', 'payment_link'],
                  ['webhook_secret', 'Webhook secret (HMAC-SHA256)', ''],
                  ['signature_header', 'Webhook signature header', 'x-signature'],
                  ['order_id_path', 'Webhook: order id path', 'data.order_id'],
                  ['status_path', 'Webhook: status path', 'data.status'],
                  ['success_value', 'Webhook: success value', 'SUCCESS'],
                ] as [string, string, string][]).map(([k, label, ph]) => (
                  <div key={k} className="space-y-1.5">
                    <Label className="text-xs">{label}</Label>
                    <Input value={gatewayForm.cfg[k] ?? ''} placeholder={ph}
                      onChange={e => setGatewayForm(f => ({ ...f, cfg: { ...f.cfg, [k]: e.target.value } }))} />
                  </div>
                ))}
                <Select value={gatewayForm.cfg.auth_style} onValueChange={v => setGatewayForm(f => ({ ...f, cfg: { ...f.cfg, auth_style: v } }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bearer">Authorization: Bearer API key</SelectItem>
                    <SelectItem value="basic">Basic auth (key:secret)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label className="text-sm">Supports deposits</Label>
                  <p className="text-xs text-muted-foreground">Available for player deposits.</p>
                </div>
                <Switch
                  checked={gatewayForm.supportsDeposits}
                  onCheckedChange={v => setGatewayForm(f => ({ ...f, supportsDeposits: v }))}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label className="text-sm">Supports payouts</Label>
                  <p className="text-xs text-muted-foreground">Available for withdrawal payouts.</p>
                </div>
                <Switch
                  checked={gatewayForm.supportsPayouts}
                  onCheckedChange={v =>
                    setGatewayForm(f => ({ ...f, supportsPayouts: v, isPrimaryPayout: v ? f.isPrimaryPayout : false }))
                  }
                />
              </div>
            </div>

            {gatewayForm.supportsDeposits && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label className="text-sm">Primary deposit key</Label>
                  <p className="text-xs text-muted-foreground">Used for deposits while deposit rotation is off.</p>
                </div>
                <Switch
                  checked={gatewayForm.isPrimary}
                  onCheckedChange={v => setGatewayForm(f => ({ ...f, isPrimary: v }))}
                />
              </div>
            )}
            {gatewayForm.supportsPayouts && (
              <div className="flex items-center justify-between rounded-lg border border-border p-3">
                <div>
                  <Label className="text-sm">Primary payout gateway</Label>
                  <p className="text-xs text-muted-foreground">Used for payouts while payout rotation is off.</p>
                </div>
                <Switch
                  checked={gatewayForm.isPrimaryPayout}
                  onCheckedChange={v => setGatewayForm(f => ({ ...f, isPrimaryPayout: v }))}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button onClick={handleGatewaySave} disabled={creatingGateway || updatingGateway}>
              {creatingGateway || updatingGateway ? 'Saving...' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!gatewayToDelete} onOpenChange={open => !open && setGatewayToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove payment gateway?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove "{gatewayToDelete?.gateway_name}" and its stored credentials. This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={handleGatewayDelete}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
