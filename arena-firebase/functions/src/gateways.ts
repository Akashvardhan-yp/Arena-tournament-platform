import { db, HttpsError, now } from './common';

/**
 * Admin-configurable gateway adapter. Admin stores api_key / api_secret + (optionally) a request template
 * in payment_gateway_settings. 'razorpay' is built in; anything else uses the generic 'custom' adapter:
 *   create_order_url   POST endpoint
 *   auth_style         'basic' (key:secret) | 'bearer' (api_key) | 'headers' (extra_headers JSON, may use {{api_key}} {{api_secret}})
 *   request_template   JSON string, placeholders: {{amount}} {{amount_paise}} {{order_ref}} {{email}} {{callback_url}}
 *   order_id_path / checkout_url_path   dot-paths into the JSON response
 */
export async function createGatewayOrder(gatewayId: string, amount: number, orderRef: string, email: string) {
  const snap = await db.doc(`payment_gateway_settings/${gatewayId}`).get();
  const raw: any = snap.data();
  const g: any = raw ? { ...raw, ...(raw.extra_config || {}), adapter: raw.provider } : raw;
  if (!g || !g.is_active) throw new HttpsError('failed-precondition', 'Payment gateway not available');
  if ((g.provider || g.adapter || '').toLowerCase() === 'zapupi') {
    if (!g.api_key) throw new HttpsError('failed-precondition', 'ZapUPI API key is missing. Add it in Admin → Payment Gateways.');
    const zapOrderId = `arena_${orderRef}`;
    const webhookUrl = `https://us-central1-${process.env.GCLOUD_PROJECT}.cloudfunctions.net/gatewayWebhook?gateway=${encodeURIComponent(gatewayId)}`;
    const response = await fetch('https://pay.zapupi.com/api/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        zap_key: g.api_key,
        order_id: zapOrderId,
        amount: amount.toFixed(2),
        remark: `Arena League wallet deposit | ${email}`,
        webhook_url: webhookUrl,
        success_url: `https://${process.env.GCLOUD_PROJECT}.web.app/wallet?deposit=return`,
        failed_url: `https://${process.env.GCLOUD_PROJECT}.web.app/wallet?deposit=failed`,
        timeout_url: `https://${process.env.GCLOUD_PROJECT}.web.app/wallet?deposit=timeout`,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const result: any = await response.json().catch(() => ({}));
    const checkoutUrl = String(result.payment_url || '');
    if (!response.ok || result.status !== 'success' || !checkoutUrl.startsWith('https://pay.zapupi.com/')) {
      console.error('ZapUPI create-order failed', response.status, result?.message || 'invalid response');
      throw new HttpsError('unavailable', String(result.message || 'ZapUPI could not create the payment order.'));
    }
    await snap.ref.update({ usage_count: (raw.usage_count || 0) + 1, last_used_at: now() });
    return { gatewayId, orderId: zapOrderId, checkoutUrl, payload: { gateway: 'ZapUPI', environment: result.environment || null } };
  }
  const callback = `https://${process.env.GCLOUD_PROJECT}.web.app/wallet`;
  const fill = (s: string) => s
    .replace(/{{amount_paise}}/g, String(Math.round(amount * 100))).replace(/{{amount}}/g, String(amount))
    .replace(/{{order_ref}}/g, orderRef).replace(/{{email}}/g, email).replace(/{{callback_url}}/g, callback)
    .replace(/{{api_key}}/g, g.api_key || '').replace(/{{api_secret}}/g, g.api_secret || '');
  const get = (o: any, path: string) => String(path || '').split('.').reduce((x: any, k) => x?.[k], o);

  let url = g.create_order_url, body = g.request_template, auth = g.auth_style || 'bearer', orderPath = g.order_id_path_response, urlPath = g.checkout_url_path;
  if ((g.adapter || '').toLowerCase() === 'razorpay') {
    url = 'https://api.razorpay.com/v1/orders'; auth = 'basic'; orderPath = 'id'; urlPath = '';
    body = '{"amount":{{amount_paise}},"currency":"INR","receipt":"{{order_ref}}"}';
  }
  if (!url || !body) throw new HttpsError('failed-precondition', 'Gateway is missing create_order_url / request_template');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth === 'basic') headers.Authorization = 'Basic ' + Buffer.from(`${g.api_key}:${g.api_secret || ''}`).toString('base64');
  else if (auth === 'bearer') headers.Authorization = `Bearer ${g.api_key}`;
  else if (g.extra_headers) Object.assign(headers, JSON.parse(fill(g.extra_headers)));

  const r = await fetch(url, { method: 'POST', headers, body: fill(body) });
  const json: any = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('gateway error', r.status, json); throw new HttpsError('unavailable', 'Gateway rejected the order'); }
  const orderId = String(get(json, orderPath || 'id') || '');
  if (!orderId) throw new HttpsError('unavailable', 'Gateway response had no order id (check order_id_path_response)');
  await snap.ref.update({ usage_count: (raw.usage_count || 0) + 1, last_used_at: now() });
  // Never return secrets. Public key id is fine for client SDK checkouts (e.g. Razorpay).
  return { gatewayId, orderId, checkoutUrl: urlPath ? String(get(json, urlPath) || '') : '', payload: { key: (g.adapter || '').toLowerCase() === 'razorpay' ? g.api_key : undefined, gateway: g.gateway_name } };
}
