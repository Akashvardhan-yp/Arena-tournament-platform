# Arena League payment infrastructure — dormant build

## Status

Payment-related code is prepared in this branch, but all new real-money operations fail closed by default. This is not a completed or production-ready cash deposit/withdrawal system. No live Firebase settings, balances, gateway credentials, hosting, or production deployment were changed.

## Implemented server-side controls

- A shared `settings/money_feature_gate` switch is required before deposit requests, admin cash deposits, paid-slot holds, or paid tournament bookings can proceed.
- A missing gate document or any value other than `enabled: true` is treated as disabled.
- The admin callable `setMoneyFeatureGate` is disable-only. It cannot be used to enable money features, and an app-entered document/reference is not accepted as legal approval.
- Deposit mode cannot be changed from `disabled` until the gate is enabled.
- Cash withdrawal requests and approvals are blocked; only rejection/refund of a legacy pending request is retained. Winners must use the non-cash prize-claim workflow.
- Existing verified deposit settlement and rejection paths are retained so already-created pending records can be reconciled safely.
- Paid tournament booking continues to use server-side transaction logic and deterministic membership records when later activated.

## Existing payment adapters

- Manual UPI: player submits UTR and payer UPI ID; an authorised administrator must verify the payment before approval.
- ZapUPI: server creates an order; wallet credit is only performed after the webhook's server-side order verification.
- Admin cash deposit: receipt reference is checked for duplicates and wallet ledger/balance writes are atomic.
- The current admin payment-settings callable only accepts ZapUPI. Razorpay, Cashfree and Stripe must not be advertised as ready until their own verified checkout and webhook adapters are implemented.

## Activation sequence (only after qualified review)

1. Confirm the exact tournament, fee, wallet, prize and reward-redemption model has been reviewed for the applicable user locations and regulatory framework.
2. Ensure a trusted backend is deployed and callable; never replace server verification or wallet transactions with client-side balance writes.
3. Obtain a written determination from qualified Indian counsel and any required recognition/registration or regulatory approval for the exact product, fees, wallet, prizes and user locations.
4. Have the backend/payment architecture independently reviewed, then make a separately reviewed code release. The in-app admin callable is intentionally unable to enable the gate.
5. Only after that release, use a controlled server-side operational procedure to configure any permitted feature gate and provider credentials. Never treat an entered document number as proof of approval.
6. Run end-to-end sandbox tests, reconciliation, refund and failure tests before any permitted live use.

To turn the gate off, an authorised administrator may call `setMoneyFeatureGate` with `enabled: false`. The operation atomically forces deposit mode to `disabled`. The callable cannot turn the gate on.

## Hosting constraint

The repository's Spark compatibility policy says Cloud Functions are compiled in CI but not deployed on Firebase Spark. Therefore this branch is source/build preparation only: server-side payment operations cannot be activated on Spark. A trusted backend deployment and its associated billing/hosting decision are required before activation. Do not deploy or change the Firebase billing plan automatically.

## Explicitly not done

- No payment provider keys, UPI IDs, webhook secrets, or merchant account details were added.
- No deposit mode or feature-gate setting was changed in production.
- No live payment, paid tournament, or cash payout was initiated.
- No production Firebase Functions or website deployment was performed.


## Additional hardening in this revision

- Removed the unreachable legacy cash-withdrawal request implementation; the callable now has one explicit fail-closed response.
- Legacy pending withdrawal cancellation/rejection validates request IDs before constructing Firestore document paths. Rejection is the only supported admin review action and restores the held winnings balance transactionally.
- The admin gate callable is disable-only. It cannot be enabled by an in-app administrator merely entering a document/reference number.
- No cash payout adapter is implemented or advertised. The existing gateway support is deposit-only and ZapUPI-specific.
