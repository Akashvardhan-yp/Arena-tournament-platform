import { onCall } from 'firebase-functions/v2/https';
import { db, HttpsError, now, newId, requireAdmin } from './common';

type GatewayInput = {
  id?: number | string;
  gatewayName?: string;
  provider?: string;
  apiKey?: string | null;
  apiSecret?: string | null;
  mode?: string;
  sortOrder?: number;
  isPrimary?: boolean;
  supportsDeposits?: boolean;
  supportsPayouts?: boolean;
  isPrimaryPayout?: boolean;
  extraConfig?: Record<string, unknown> | null;
};

export const loadPaymentGatewaySettings = onCall(async req => {
  requireAdmin(req);
  const snap = await db.collection('payment_gateway_settings').orderBy('sort_order', 'asc').get();
  return snap.docs.map(row => {
    const d = row.data() as any;
    return {
      ...d, api_key: '', api_secret: null,
      api_key_present: !!d.api_key, api_secret_present: !!d.api_secret,
      extra_config: d.extra_config ? { ...d.extra_config, webhook_secret: '' } : null,
    };
  });
});

/** List is handled in the app from Firestore; secrets are never returned to clients. */
export const savePaymentGatewaySetting = onCall(async req => {
  const { email } = requireAdmin(req);
  const p = (req.data || {}) as GatewayInput;
  const id = Number(p.id || 0) || newId();
  const name = String(p.gatewayName || '').trim().slice(0, 100);
  const provider = String(p.provider || '').trim().toLowerCase();
  const apiKey = String(p.apiKey || '').trim();
  const mode = String(p.mode || 'test').toLowerCase();
  const supportsDeposits = p.supportsDeposits === true;

  if (!name) throw new HttpsError('invalid-argument', 'Gateway name is required.');
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpsError('invalid-argument', 'Invalid gateway ID.');
  if (provider !== 'zapupi') {
    throw new HttpsError('failed-precondition',
      'This build has a verified live checkout adapter for ZapUPI. Razorpay, Cashfree and Stripe need their own checkout and webhook verification integration before they can accept deposits.');
  }
  if (!supportsDeposits) throw new HttpsError('invalid-argument', 'Enable deposit support for this gateway.');
  if (mode !== 'test' && mode !== 'live') throw new HttpsError('invalid-argument', 'Gateway mode must be test or live.');

  const ref = db.doc(`payment_gateway_settings/${id}`);
  await db.runTransaction(async tx => {
    const [existing, primaryRows] = await Promise.all([
      tx.get(ref),
      tx.get(db.collection('payment_gateway_settings').where('is_primary', '==', true)),
    ]);
    const previous = existing.exists ? existing.data() as any : null;
    if (p.id && !previous) throw new HttpsError('not-found', 'Payment gateway not found.');
    const key = apiKey || String(previous?.api_key || '');
    if (!key) throw new HttpsError('invalid-argument', 'ZapUPI API key is required.');
    const isPrimary = p.isPrimary === true;
    if (isPrimary) {
      primaryRows.docs.forEach(row => {
        if (row.id !== String(id)) tx.update(row.ref, { is_primary: false, updated_at: now(), updated_by: email });
      });
    }
    const stamp = now();
    tx.set(ref, {
      id, gateway_name: name, provider: 'zapupi', api_key: key,
      // Keep existing secret/config if omitted; ZapUPI does not require an API secret.
      api_secret: p.apiSecret ? String(p.apiSecret) : (previous?.api_secret || null),
      mode, sort_order: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : 0,
      is_active: previous ? previous.is_active === true : true,
      is_primary: isPrimary ? true : (previous?.is_primary === true),
      is_primary_payout: false, supports_deposits: true, supports_payouts: false,
      extra_config: null, usage_count: Number(previous?.usage_count || 0),
      created_by: previous?.created_by || email, updated_by: email,
      created_at: previous?.created_at || stamp, updated_at: stamp,
    }, { merge: true });
  });
  return { id };
});

export const setPaymentGatewaySettingActive = onCall(async req => {
  const { email } = requireAdmin(req);
  const id = Number(req.data?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpsError('invalid-argument', 'Invalid gateway ID.');
  const active = req.data?.isActive === true;
  const ref = db.doc(`payment_gateway_settings/${id}`);
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError('not-found', 'Payment gateway not found.');
    tx.update(ref, {
      is_active: active,
      ...(active ? {} : { is_primary: false }),
      updated_by: email, updated_at: now(),
    });
  });
  return { ok: true };
});

export const setPaymentGatewaySettingPrimary = onCall(async req => {
  const { email } = requireAdmin(req);
  const id = Number(req.data?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpsError('invalid-argument', 'Invalid gateway ID.');
  await db.runTransaction(async tx => {
    const [target, all] = await Promise.all([
      tx.get(db.doc(`payment_gateway_settings/${id}`)),
      tx.get(db.collection('payment_gateway_settings')),
    ]);
    const data = target.data() as any;
    if (!target.exists || data?.is_active !== true || data?.supports_deposits !== true) {
      throw new HttpsError('failed-precondition', 'Choose an active deposit gateway.');
    }
    all.docs.forEach(row => tx.update(row.ref, {
      is_primary: row.id === String(id), updated_by: email, updated_at: now(),
    }));
  });
  return { ok: true };
});

export const deletePaymentGatewaySetting = onCall(async req => {
  const { email } = requireAdmin(req);
  const id = Number(req.data?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpsError('invalid-argument', 'Invalid gateway ID.');
  const ref = db.doc(`payment_gateway_settings/${id}`);
  await db.runTransaction(async tx => {
    const [target, all] = await Promise.all([tx.get(ref), tx.get(db.collection('payment_gateway_settings'))]);
    if (!target.exists) throw new HttpsError('not-found', 'Payment gateway not found.');
    const data = target.data() as any;
    if (data?.is_primary === true) {
      const replacement = all.docs.find(row =>
        row.id !== String(id) && row.data().is_active === true && row.data().supports_deposits === true);
      if (!replacement) throw new HttpsError('failed-precondition', 'Set another active deposit gateway as Primary first.');
      tx.update(replacement.ref, { is_primary: true, updated_by: email, updated_at: now() });
    }
    tx.delete(ref);
  });
  return { ok: true };
});

/**
 * Explicit activation gate. Enabling requires an administrator to attest that
 * qualified review for the exact product model has been completed and record
 * the supporting reference. This is an audit control, not legal verification.
 */
export const setMoneyFeatureGate = onCall(async req => {
  const { email } = requireAdmin(req);
  const enabled = req.data?.enabled === true;
  const approvalReference = String(req.data?.approvalReference || '').trim().slice(0, 160);
  const confirmLegalReview = req.data?.confirmLegalReview === true;
  if (enabled && (!confirmLegalReview || approvalReference.length < 8)) {
    throw new HttpsError('failed-precondition',
      'Before activation, confirm the legal review and enter its document/reference number.');
  }
  await db.doc('settings/money_feature_gate').set({
    id: 'money_feature_gate',
    enabled,
    approval_reference: enabled ? approvalReference : null,
    updated_by: email,
    updated_at: now(),
  }, { merge: true });
  if (!enabled) {
    await db.doc('settings/deposit_mode').set({
      id: 'deposit_mode', deposit_mode: 'disabled', updated_by: email, updated_at: now(),
    }, { merge: true });
  }
  return { ok: true, enabled };
});

export const updateDepositMode = onCall(async req => {
  const { email } = requireAdmin(req);
  const mode = String(req.data?.depositMode || '');
  if (!['manual_upi', 'gateway', 'both', 'disabled'].includes(mode)) {
    throw new HttpsError('invalid-argument', 'Choose Manual UPI, Gateway, Both, or Disabled.');
  }
  if (mode !== 'disabled' && (await db.doc('settings/money_feature_gate').get()).data()?.enabled !== true) {
    throw new HttpsError('failed-precondition', 'Complete the compliance review and activate the real-money feature gate first.');
  }
  if (mode === 'manual_upi' || mode === 'both') {
    const upi = await db.collection('upi_payment_settings').where('is_active', '==', true).limit(1).get();
    if (upi.empty) throw new HttpsError('failed-precondition', 'Add and activate at least one UPI collection ID first.');
  }
  if (mode === 'gateway' || mode === 'both') {
    const gateways = await db.collection('payment_gateway_settings')
      .where('is_active', '==', true).where('supports_deposits', '==', true).limit(20).get();
    const ready = gateways.docs.some(row => {
      const d = row.data() as any;
      return String(d.provider || '').toLowerCase() === 'zapupi' && String(d.mode || '').toLowerCase() === 'live' && String(d.api_key || '').trim().length > 0;
    });
    if (!ready) throw new HttpsError('failed-precondition', 'Add an active ZapUPI gateway with its API key and set it to Live mode first.');
  }
  await db.doc('settings/deposit_mode').set({
    id: 'deposit_mode', deposit_mode: mode, updated_by: email, updated_at: now(),
  }, { merge: true });
  return { ok: true, deposit_mode: mode };
});
