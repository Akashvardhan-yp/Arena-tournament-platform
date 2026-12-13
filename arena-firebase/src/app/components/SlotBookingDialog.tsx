import { useEffect, useMemo, useState } from 'react';
import { useMutateAction } from '@arena/firebase-data';
import lockSlots from '@/actions/lockSlots';
import releaseSlotLocks from '@/actions/releaseSlotLocks';
import confirmPaidSlotBooking from '@/actions/confirmPaidSlotBooking';
import confirmFreeSlotBooking from '@/actions/confirmFreeSlotBooking';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { formatCurrency } from '@/app/lib/format';
import { SUNDAY_SPECIAL_CASH_FEE } from '@/app/lib/walletRules';
import { buildTeamGroups } from '@/app/lib/slots';
import type { Tournament, PassCoupon } from '@/app/lib/types';
import { toast } from 'sonner';
import { Loader2, Ticket } from 'lucide-react';

interface SlotBookingDialogProps {
  tournament: Tournament;
  playerId: number;
  username: string;
  slotNumbers: number[];
  walletBalance: number;
  coinBalance: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBooked: () => void;
  onInsufficientBalance: () => void;
  availableCoupons?: PassCoupon[];
}

export default function SlotBookingDialog({
  tournament,
  playerId,
  username,
  slotNumbers,
  walletBalance,
  coinBalance,
  open,
  onOpenChange,
  onBooked,
  onInsufficientBalance,
  availableCoupons = [],
}: SlotBookingDialogProps) {
  const [lockSlotsAction, locking] = useMutateAction(lockSlots);
  const [releaseLocks] = useMutateAction(releaseSlotLocks);
  const [confirmPaid, confirmingPaid] = useMutateAction(confirmPaidSlotBooking);
  const [confirmFree, confirmingFree] = useMutateAction(confirmFreeSlotBooking);

  const [locked, setLocked] = useState(false);
  const [names, setNames] = useState<Record<number, string>>({});
  const [lockError, setLockError] = useState<string | null>(null);
  const [selectedCouponId, setSelectedCouponId] = useState<number | null>(null);

  const isFree = Number(tournament.entry_fee) === 0 && !tournament.is_sunday_special;
  const usesFreeFlow = isFree || !!tournament.is_sunday_special;
  const couponEligible = !usesFreeFlow && tournament.arena_pass_eligible && availableCoupons.length > 0;
  const selectedCoupon = availableCoupons.find(c => c.id === selectedCouponId) ?? null;
  const rawTotal = usesFreeFlow ? 0 : Number(tournament.entry_fee) * slotNumbers.length;
  const discount = selectedCoupon ? Math.min(Number(selectedCoupon.value), rawTotal) : 0;
  const totalAmount = Math.max(rawTotal - discount, 0);
  const totalCoins = tournament.is_sunday_special ? Number(tournament.entry_coins) : 0;
  const sundayCashFee = tournament.is_sunday_special ? SUNDAY_SPECIAL_CASH_FEE : 0;

  const groups = useMemo(() => buildTeamGroups(tournament.max_participants, tournament.team_size ?? 1), [tournament]);
  const slotPosition = useMemo(() => {
    const map = new Map<number, { teamIndex: number | null; teamSlot: string | null }>();
    for (const g of groups) {
      for (const r of g.rows) {
        map.set(r.slotNumber, { teamIndex: (tournament.team_size ?? 1) > 1 ? g.teamIndex : null, teamSlot: (tournament.team_size ?? 1) > 1 ? r.teamSlot : null });
      }
    }
    return map;
  }, [groups, tournament.team_size]);

  useEffect(() => {
    if (!open) {
      setLocked(false);
      setNames({});
      setLockError(null);
      return;
    }
    let cancelled = false;
    setLockError(null);
    if (tournament.is_sunday_special) {
      setLocked(false);
      setLockError('Sunday Special booking is not yet supported by the secure Firebase booking service. Please contact the administrator.');
      return () => { cancelled = true; };
    }
    lockSlotsAction({ tournamentId: tournament.id, playerId, slotNumbers })
      .then(rows => {
        if (cancelled) return;
        const lockedCount = Array.isArray(rows) ? rows.length : 0;
        if (lockedCount !== slotNumbers.length) {
          setLockError('One or more selected slots were just taken by someone else. Please pick different slots.');
          return;
        }
        setLocked(true);
        setNames(prev => {
          const next = { ...prev };
          slotNumbers.forEach((s, i) => {
            if (!next[s]) next[s] = i === 0 ? username : '';
          });
          return next;
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : '';
          setLockError(message || (isFree
            ? 'Could not reserve the selected slots. Please try again.'
            : 'Secure paid booking is unavailable. The administrator must deploy the Firebase booking functions before accepting wallet entry fees.'));
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isFree, tournament.is_sunday_special, tournament.id, playerId, slotNumbers.join(',')]);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && locked) {
      releaseLocks({ tournamentId: tournament.id, playerId, slotNumbers }).catch(() => {});
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = async () => {
    if (!locked) return;
    const missingName = slotNumbers.some(s => !names[s]?.trim());
    if (missingName) {
      toast.error('Enter an in-game name for every slot.');
      return;
    }
    try {
      if (usesFreeFlow) {
        const pos = slotPosition.get(slotNumbers[0]);
        const rows = await confirmFree({
          tournamentId: tournament.id,
          playerId,
          slotNumber: slotNumbers[0],
          teamIndex: pos?.teamIndex ?? null,
          teamSlot: pos?.teamSlot ?? null,
          inGameName: names[slotNumbers[0]],
        });
        const success = Boolean(rows?.[0]?.success);
        if (!success) {
          if (tournament.is_sunday_special && coinBalance < totalCoins) {
            toast.error(`You need ${totalCoins} coins to join this Sunday Special.`);
          } else if (tournament.is_sunday_special && walletBalance < sundayCashFee) {
            toast.error(`You need ${formatCurrency(sundayCashFee)} in your wallet to join this Sunday Special.`);
          } else {
            toast.error('This slot was just taken. Please pick another one.');
          }
          onOpenChange(false);
          return;
        }
        toast.success('Slot booked!');
        onOpenChange(false);
        onBooked();
        return;
      }

      if (walletBalance < totalAmount) {
        onOpenChange(false);
        onInsufficientBalance();
        return;
      }

      const rows = await confirmPaid({
        tournamentId: tournament.id,
        bookedByPlayerId: playerId,
        slotNumbers,
        teamIndexes: slotNumbers.map(s => slotPosition.get(s)?.teamIndex ?? null),
        teamSlots: slotNumbers.map(s => slotPosition.get(s)?.teamSlot ?? null),
        inGameNames: slotNumbers.map(s => names[s]),
        playerIds: slotNumbers.map(() => playerId),
        couponId: selectedCouponId,
      });
      const success = Boolean(rows?.[0]?.success);
      if (!success) {
        toast.error(
          selectedCouponId
            ? 'Payment could not be completed. Your coupon may have expired or you reached this month\'s discounted-entry limit.'
            : 'Payment could not be completed. Balance may be insufficient or slots were just taken.',
        );
        onOpenChange(false);
        return;
      }
      toast.success(`Booked ${slotNumbers.length} slot(s)!`);
      onOpenChange(false);
      onBooked();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Booking failed. Please try again.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm Your Slot{slotNumbers.length > 1 ? 's' : ''}</DialogTitle>
        </DialogHeader>

        {locking && !locked && !lockError && (
          <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Reserving your slot(s)...
          </div>
        )}

        {lockError && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-600">{lockError}</div>
        )}

        {locked && (
          <div className="space-y-4">
            <div className="space-y-3">
              {slotNumbers.map(s => {
                const pos = slotPosition.get(s);
                return (
                  <div key={s} className="space-y-1">
                    <Label className="text-xs text-muted-foreground">
                      {pos?.teamSlot ? `Team ${pos.teamIndex} - Slot ${pos.teamSlot}` : `Slot #${s}`} - In-game name
                    </Label>
                    <Input
                      value={names[s] ?? ''}
                      onChange={e => setNames(prev => ({ ...prev, [s]: e.target.value }))}
                      placeholder="Enter in-game name"
                    />
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Slots selected</span>
                <span className="font-semibold">{slotNumbers.length}</span>
              </div>
              {!isFree && !tournament.is_sunday_special && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Entry fee per slot</span>
                    <span className="font-semibold">{formatCurrency(tournament.entry_fee)}</span>
                  </div>
                  {couponEligible && (
                    <div className="space-y-1.5 border-t border-border pt-2">
                      <Label className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Ticket className="h-3 w-3" /> Arena Pass coupon
                      </Label>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCouponId(null)}
                          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                            selectedCouponId === null ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'
                          }`}
                        >
                          No coupon
                        </button>
                        {availableCoupons.map(c => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedCouponId(c.id)}
                            className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                              selectedCouponId === c.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'
                            }`}
                          >
                            {c.code} · {formatCurrency(c.value)} off
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="flex items-center justify-between text-xs text-emerald-600">
                      <span>Coupon discount</span>
                      <span>-{formatCurrency(discount)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-border pt-2">
                    <span className="font-semibold">Total to pay</span>
                    <span className="font-semibold text-primary">{formatCurrency(totalAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Wallet balance</span>
                    <span>{formatCurrency(walletBalance)}</span>
                  </div>
                </>
              )}
              {tournament.is_sunday_special && (
                <>
                  <div className="flex items-center justify-between border-t border-border pt-2">
                    <span className="font-semibold">Entry cost</span>
                    <span className="font-semibold text-primary">
                      {formatCurrency(sundayCashFee)} + {totalCoins} coins
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Wallet balance</span>
                    <span>{formatCurrency(walletBalance)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Coin balance</span>
                    <span>{coinBalance} coins</span>
                  </div>
                </>
              )}
              {isFree && !tournament.is_sunday_special && (
                <div className="flex items-center justify-between border-t border-border pt-2">
                  <span className="font-semibold">Entry cost</span>
                  <span className="font-semibold text-emerald-600">Free</span>
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="flex-row gap-2 sm:justify-between">
          <Button variant="outline" className="flex-1" onClick={() => handleClose(false)}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            disabled={!locked || confirmingPaid || confirmingFree}
            onClick={handleConfirm}
          >
            {confirmingPaid || confirmingFree ? 'Confirming...' : usesFreeFlow ? 'Confirm Join' : 'Pay & Confirm'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
