import { core } from './core';
import { growth } from './growth';

export type Ctx = { uid: string; email: string; emailVerified: boolean; createdAt: string; roles: string[]; staffPermissions: string[]; isAdmin: boolean };
export type Handler = (params: any, ctx: Ctx) => Promise<any>;

// Firebase Spark release: only Firestore/Auth-backed handlers are exposed.
// Paid tournament booking and gateway settlement remain disabled on Spark.
// Daily check-in and admin-triggered, resumable cancellation refunds use Firestore transactions.
export const HANDLERS: Record<string, Handler> = { ...core, ...growth };
