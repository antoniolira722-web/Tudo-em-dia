# Security Specification — Tudo em Dia (Plans, Billing & Admin RBAC)

## 1. Data Invariants
1. **Bootstrapped Admin Only**: Only verified `antoniolira722@gmail.com` or an existing `/admins/{uid}` document can perform admin operations (listing all users, approving/revoking complimentary access, approving subscription requests, updating billing settings).
2. **No Self-Upgrade**: A regular user can create `/users/{uid}` ONLY with `plan: 'free'`, `accessStatus: 'free'`, `billingCycle: 'none'`, `compedNote: ''`, `expiresAt: ''`, and CANNOT modify any subscription/brinde field on update.
3. **PII Isolation**: User emails on `/users/{uid}`, `/comped_invites/{inviteId}`, and `/subscription_requests/{requestId}` are readable strictly by the owning verified user (`isOwner` / matching verified email) or `isAdmin()`.
4. **Master Gate on Subcollections**: Transactions, budgets, and goals require `userProfileExists(userId)` and strict `userId == request.auth.uid`.
5. **Terminal State Protection**: Subscription requests created by users MUST start with `status: 'pending'` and `adminNote: ''`; only `isAdmin()` can transition requests to `'approved'` or `'rejected'`.
6. **Temporal Integrity**: All `createdAt` (on create) and `updatedAt` (on create/update) fields MUST equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Upgrade on Create**: Non-admin creates `/users/{uid}` with `plan: 'pro'`, `accessStatus: 'comped'`.
2. **Self-Upgrade on Update**: Non-admin updates `/users/{uid}` changing `plan` from `'free'` to `'pro'` or `accessStatus` to `'comped'`.
3. **Email Spoof Admin**: Unverified token (`email_verified: false`) with `email: 'antoniolira722@gmail.com'` tries to list `/users`.
4. **Non-Admin User Scraping**: Regular verified user tries to `list /users` or `get /users/{otherUid}`.
5. **Fake Comped Invite Creation**: Non-admin tries to create `/comped_invites/self_vip` with their own email.
6. **Other User Invite Read**: Regular user tries to read another user's `/comped_invites/{id}` where `email != request.auth.token.email`.
7. **Self-Approved Subscription Request**: Non-admin creates `/subscription_requests/{id}` with `status: 'approved'`.
8. **User Editing Request Status**: Non-admin updates their own `/subscription_requests/{id}` to `status: 'approved'`.
9. **Billing Settings Tampering**: Non-admin updates `/app_settings/billing` to set `monthlyPrice: 0` or change `pixKey`.
10. **Shadow Field Injection**: User creates `/users/{uid}` with extra field `isAdmin: true`.
11. **Admin Escalation**: Non-admin writes `/admins/{ownUid}`.
12. **Oversized ID / Value Poisoning**: User attempts write with 200-char doc ID or 500-char `compedNote` / `payerNote`.
