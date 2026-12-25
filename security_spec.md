# Smart Pharmacy — Firestore Security Specification (Phase 0)

## 1. Data Invariants & Master Source of Truth

1. **Identity & RBAC Source of Truth**: User roles live exclusively in `/users/{userId}` (`role` enum) and `/admins/{adminUid}` (existence marker). Custom auth claims are never trusted. Only verified email `mullertesfaye101@gmail.com` or an existing `/admins/{uid}` document grants `isAdmin()`.
2. **Self-Registration Guard**: New users may only create `/users/{userId}` with `role == 'customer'` unless their verified token email matches the bootstrapped admin email (`mullertesfaye101@gmail.com`). Users can never modify their own `role`, `active`, or `uid`.
3. **PII Isolation**: User email, phone, and address are isolated under `/users/{userId}/private/info`, readable and writable strictly by `isOwner(userId)` or `isAdmin()`.
4. **Catalog & Batch Integrity**: Products and batches are writable only by verified `chief_pharmacist`, `branch_pharmacist`, or `storekeeper` (plus `cashier` limited to stock deduction via `physical` updates on batches during POS sales).
5. **Prescription & Order Privacy**: Non-staff customers can only `get`/`list` their own orders (`resource.data.customerUid == request.auth.uid`), prescriptions (`resource.data.patientUid == request.auth.uid`), and deliveries (`resource.data.customerUid == request.auth.uid`). Staff can read operational queues.
6. **Terminal State Locking**: Once a `purchaseOrders` doc reaches `Received`, a `deliveries` doc reaches `Delivered`, or a `prescriptions` doc reaches `Approved`/`Rejected`, non-admin users cannot revert or mutate it.
7. **Immutable Audit Trail**: `/auditLogs/{logId}` supports `create` for verified staff/admin with `actorUid == request.auth.uid` and `createdAt == request.time`. `update` and `delete` are denied for everyone.
8. **Temporal Integrity & Path Hardening**: Every single-doc operation validates `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every `createdAt` on create and `updatedAt` on update must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Self-Assigned Admin Role** (`create /users/attacker`): `{ "uid": "attacker", "role": "chief_pharmacist", ... }` → **DENIED** (non-admin cannot self-assign staff role).
2. **Privilege Escalation Update** (`update /users/cashier`): `{ "role": "chief_pharmacist" }` → **DENIED** (`affectedKeys()` blocks `role` for non-admins).
3. **Unverified Admin Email Spoof** (`auth: { email: "mullertesfaye101@gmail.com", email_verified: false }`) → **DENIED** (`email_verified == true` required).
4. **Cross-User PII Read** (`get /users/victim/private/info` as another user) → **DENIED** (strict `isOwner || isAdmin`).
5. **Blanket Order List Scrape** (`list /orders` as customer without `customerUid == uid` filter) → **DENIED** (rule checks `resource.data.customerUid == request.auth.uid` for non-staff).
6. **Shadow Field Injection** (`create /products/p1` with extra `{ "isApproved": true }`) → **DENIED** (`hasOnly()` rejects unknown fields).
7. **ID Poisoning** (`create /products/a...200chars...` or spaces) → **DENIED** (`isValidId()` rejects invalid IDs).
8. **Forged Timestamp** (`create /auditLogs/l1` with client past `createdAt`) → **DENIED** (`createdAt == request.time`).
9. **Audit Log Tampering** (`update` or `delete /auditLogs/l1` even as admin) → **DENIED** (append-only).
10. **Customer Approving Own Rx** (`update /prescriptions/rx1` setting `status: "Approved"` as customer) → **DENIED** (only pharmacist/admin can review Rx).
11. **Terminal State Revert** (`update /purchaseOrders/po1` from `Received` back to `Ordered` by storekeeper) → **DENIED** (terminal lock, admin override only).
12. **Negative Stock / Price Poisoning** (`update /batches/b1` setting `physical: -50` or `string`) → **DENIED** (`isValidBatch` enforces `number`, `physical >= 0`, `reserved >= 0`, `physical >= reserved`).
