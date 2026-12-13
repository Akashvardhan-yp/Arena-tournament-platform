import { core } from './core';
import { growth } from './growth';
import { call } from '../config';
import { one } from '../db';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

// Every action name the UI can call. Anything missing here throws "not ported yet" (see `npm run coverage`).
const baseHandlers: Record<string, Handler> = { ...core, ...growth };

export const HANDLERS: Record<string, Handler> = {
  ...baseHandlers,
  // Wallet settlement runs only in trusted Firebase Functions, never in the app client.
  lockSlots: async (params, ctx) => {
    const tournamentId = Number(params?.tournamentId);
    const tournament = await one<any>('public_tournaments', tournamentId);
    const needsSecureWalletHold = Number(tournament?.entry_fee || 0) > 0
      && Number(tournament?.entry_coins || 0) === 0
      && tournament?.is_sunday_special !== true;
    if (!needsSecureWalletHold) return baseHandlers.lockSlots(params, ctx);
    const hold = await call<any>('holdPaidTournamentSlots', params);
    return hold?.handled ? hold.slots : baseHandlers.lockSlots(params, ctx);
  },
  confirmPaidSlotBooking: async params => [await call('bookPaidTournamentSlot', params)],
  // Close booking and issue idempotent wallet refunds before the normal admin
  // tournament editor saves the remaining tournament fields.
  updateTournament: async (params, ctx) => {
    if (String(params?.status || '') === 'cancelled') {
      const id = Number(params.id);
      const previous = await one<any>('tournaments', id) ?? await one<any>('public_tournaments', id);
      const hasWalletEntryFee = Number(previous?.entry_fee || 0) > 0;
      const hasCoinEntryFee = Number(previous?.entry_coins || 0) > 0 || previous?.is_sunday_special === true;
      if (hasWalletEntryFee || hasCoinEntryFee) {
        // Secure cancellation runs only for tournaments with money/coins to refund.
        // Free tournament cancellation remains available without Cloud Functions.
        await call('cancelTournamentAndRefund', { tournamentId: id });
      }
    }
    return baseHandlers.updateTournament(params, ctx);
  },
};
