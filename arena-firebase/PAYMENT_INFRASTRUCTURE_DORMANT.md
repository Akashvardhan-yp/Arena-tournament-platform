# Arena League payment infrastructure — dormant build

## Status

Payment code is prepared in this branch, but all new real-money operations fail closed by default. No live Firebase settings, balances, gateway credentials, hosting, or production deployment were changed.

## Implemented server-side controls

- A shared `settings/money_feature_gate` switch is required before deposit requests, admin cash deposits, paid-slot holds, or paid tournament bookings can proceed.
- A missing gate document or any value other than `enabled: true` is treated as disabled.
- The admin callable `setMoneyFeatureGate` records an activation reference and an explicit confirmation that qualified legal review was completed. This is an audit acknowledgement, not legal verification.
- Deposit mode cannot be changed from `disabled` until the gate is enabled.
- Cash withdrawal requests and cash-withdrawal approvals are blocked; winners must use the non-cash prize-claim workflow.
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
3. An authorised administrator calls `setMoneyFeatureGate` with `enabled: true`, `confirmLegalReview: true`, and the supporting review/document reference.
4. Configure the required UPI collection account and/or ZapUPI credentials securely.
5. Set deposit mode to `manual_upi`, `gateway`, or `both` using the admin callable.
6. Run end-to-end test payments and webhook reconciliation in a controlled test environment before any live use.

To turn the gate off, call `setMoneyFeatureGate` with `enabled: false`. This also forces deposit mode to `disabled`.

## Hosting constraint

The repository's Spark compatibility policy says Cloud Functions are compiled in CI but not deployed on Firebase Spark. Therefore this branch is source/build preparation only: server-side payment operations cannot be activated on Spark. A trusted backend deployment and its associated billing/hosting decision are required before activation. Do not deploy or change the Firebase billing plan automatically.

## Explicitly not done

- No payment provider keys, UPI IDs, webhook secrets, or merchant account details were added.
- No deposit mode or feature-gate setting was changed in production.
- No live payment, paid tournament, or cash payout was initiated.
- No production Firebase Functions or website deployment was performed.
