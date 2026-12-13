import { core } from './core';
import { growth } from './growth';
import { call } from '../config';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

// Every action name the UI can call. Anything missing here throws "not ported yet" (see `npm run coverage`).
const baseHandlers: Record<string, Handler> = { ...core, ...growth };

export const HANDLERS: Record<string, Handler> = {
  ...baseHandlers,
  // Wallet settlement runs only in trusted Firebase Functions, never in the app client.
  lockSlots: async (params, ctx) => {
    const hold = await call<any>('holdPaidTournamentSlots', params);
    return hold?.handled ? hold.slots : baseHandlers.lockSlots(params, ctx);
  },
  confirmPaidSlotBooking: async params => call('bookPaidTournamentSlot', params),
  // Close booking and issue idempotent wallet refunds before the normal admin
  // tournament editor saves the remaining tournament fields.
  updateTournament: async (params, ctx) => {
    if (String(params?.status || '') === 'cancelled') {
      await call('cancelTournamentAndRefund', { tournamentId: Number(params.id) });
    }
    return baseHandlers.updateTournament(params, ctx);
  },
};
