import { core } from './core';
import { growth } from './growth';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

// Firebase Spark release: only Firestore/Auth-backed handlers are exposed.
// Paid tournament settlement and paid cancellation refunds remain disabled until a
// fully rule-validated Firestore transaction implementation is deployed.
export const HANDLERS: Record<string, Handler> = { ...core, ...growth };
