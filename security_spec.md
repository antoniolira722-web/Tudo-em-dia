# Tudo em Dia — Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`transactions`, `budgets`, `goals`) belongs exclusively to `userId` and must store `uid == request.auth.uid` (on profile) or `userId == request.auth.uid` (on subcollection docs).
2. **Master Gate**: No `transaction`, `budget`, or `goal` document can be created or updated unless the parent `/users/{userId}` profile document exists.
3. **No Self-Privilege / Plan Escalation**: Users can only create their profile with `plan == "free"` and are strictly forbidden from modifying `plan` via client SDK updates.
4. **Immutable Ownership & Timestamps**: `uid`, `userId`, and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on create and `updatedAt` must equal `request.time` on both create and update.
5. **Bounded Types & Strict Keys**: Every document enforces exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string lengths, enum validation, ISO date format `^\d{4}-\d{2}-\d{2}$`, and numeric bounds (`amount > 0`, `limit >= 0`).
6. **Zero PII Exposure**: Listing `/users` is completely forbidden (`allow list: if false`); `get` on `/users/{userId}` requires `request.auth.uid == userId`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-user read**: Authenticated user `alice` tries to `get` `/users/bob/transactions/tx1`.
2. **Blanket user list**: Authenticated user `alice` tries to `list` `/users`.
3. **Plan self-upgrade on create**: `alice` tries to create `/users/alice` with `{ plan: "pro", ... }`.
4. **Plan self-upgrade on update**: `alice` tries to update `/users/alice` changing `plan` from `"free"` to `"pro"`.
5. **Shadow field injection**: `alice` creates a transaction with extra ghost key `{ isAdmin: true }`.
6. **Identity spoofing**: `alice` creates `/users/alice/transactions/t1` with `{ userId: "bob" }`.
7. **Unverified email write**: Authenticated user with `email_verified: false` tries to create a transaction.
8. **Orphan subcollection write**: `alice` tries to create `/users/alice/transactions/t1` before `/users/alice` exists.
9. **Resource poisoning (oversized string)**: `alice` creates a transaction with a 200-character `title` (limit is 80).
10. **Path ID poisoning**: `alice` creates `/users/alice/transactions/bad..id$with%chars`.
11. **Backdated timestamp tampering**: `alice` creates a transaction with client-supplied `createdAt` != `request.time`.
12. **Negative/invalid value poisoning**: `alice` updates a transaction setting `amount: -500` or `status: "hacked"`.
