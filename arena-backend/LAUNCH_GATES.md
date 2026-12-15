# Arena League production launch gates

Status: **NOT APPROVED FOR PUBLIC PRODUCTION CUTOVER**

- [ ] Complete repository/source and Firebase data inventory.
- [ ] Complete CodeIgniter application skeleton and CI workflow.
- [ ] MySQL schema reviewed and migration-tested against a copy of production data.
- [ ] Authentication migration and account-recovery tests pass.
- [ ] Every existing frontend action mapped to an implemented API endpoint.
- [ ] Admin/staff permissions enforced server-side.
- [ ] Tournament booking concurrency and idempotency tests pass.
- [ ] Wallet ledger reconciliation and immutable audit trail verified.
- [ ] ZapUPI sandbox integration and signed webhook verification tested.
- [ ] Written Indian legal review of the exact esports classification, registration and fee/prize model.
- [ ] Written payment-provider approval for the exact merchant category and transaction flow.
- [ ] Live-money flag remains false until all legal/provider gates are signed off.
- [ ] Privacy policy, terms, grievance/support contact and refund policy reviewed.
- [ ] Android and website regression tests pass.
- [ ] Backup restoration and rollback rehearsal pass.
- [ ] Staged load tests pass at agreed concurrency and latency targets.
- [ ] Production monitoring, alerting and incident response are configured.
- [ ] Final release signed off by the operator.

A successful build or health check is not evidence that the product is ready to accept public payments.
