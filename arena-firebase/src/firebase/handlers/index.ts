import { core } from './core';
import { growth } from './growth';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

// Every action name the UI can call. Anything missing here throws "not ported yet" (see `npm run coverage`).
export const HANDLERS: Record<string, Handler> = { ...core, ...growth };
