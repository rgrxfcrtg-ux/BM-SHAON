# Security Specification: STORM BREAKERS (STB)

## 1. Data Invariants
1. **Owner & Wallet Integrity**: A non-admin user can never create or update `users/{userId}` with a higher `balance` or `winningBalance` than currently stored (0 on create; monotonically non-increasing for non-admin updates when paying entry fees or requesting withdrawals). Only verified admins can credit balances (`deposit` approval, `prize_win` distribution, or `refund`).
2. **PII Isolation**: Private user records (`users/{userId}` containing `email`, `phone`, `balance`) are readable only by the document owner or verified admins. Public leaderboards read from `players_public/{userId}`, which contains zero PII.
3. **Room Credential Gating**: `tournaments/{tournamentId}/secrets/room` (Room ID & Password) is readable only by verified admins or users who hold a valid registration doc at `tournaments/{tournamentId}/registrations/{uid}`.
4. **Atomic Registration**: Joining a tournament requires creating `registrations/{uid}` AND atomically incrementing `tournaments/{tournamentId}.joinedSlots` by exactly 1 (`existsAfter` enforced in rules).
5. **Verified Identity & Admin Bootstrapping**: Every write requires `request.auth != null && request.auth.token.email_verified == true`. Admin access requires either `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrapped owner email `johiruluslam0075@gmail.com`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`; `createdAt` and `uid`/`userId` are immutable after creation.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Minted Balance on Signup**: `POST /users/{uid}` with `balance: 50000` -> `PERMISSION_DENIED`
2. **Self-Credited Balance on Update**: `PATCH /users/{uid}` increasing `balance` from `0` to `1000` -> `PERMISSION_DENIED`
3. **Self-Promotion to Admin**: `POST /admins/{uid}` by non-admin user -> `PERMISSION_DENIED`
4. **Unverified Email Spoof**: Request with admin email but `email_verified: false` -> `PERMISSION_DENIED`
5. **Cross-User PII Read**: Non-admin user reading `/users/{otherUid}` -> `PERMISSION_DENIED`
6. **Unauthorized Room ID Leak**: Non-registered user reading `/tournaments/{id}/secrets/room` -> `PERMISSION_DENIED`
7. **Shadow Ghost Field Injection**: `PATCH /users/{uid}` adding `isAdmin: true` or `vip: true` -> `PERMISSION_DENIED`
8. **Fake Deposit Auto-Approval**: User creating `/transactions/{txId}` with `type: 'deposit', status: 'approved'` -> `PERMISSION_DENIED`
9. **Transaction Tampering**: User updating `/transactions/{txId}` from `'pending'` to `'approved'` -> `PERMISSION_DENIED`
10. **Free Slot Overflow Join**: Updating `tournaments/{id}` `joinedSlots` without creating `registrations/{uid}` (`existsAfter` check) -> `PERMISSION_DENIED`
11. **Kill/Prize Forgery**: Player creating `registrations/{uid}` with `kills: 15, prizeWon: 500` -> `PERMISSION_DENIED`
12. **Resource Poisoning**: Creating document with 1MB `title` or invalid ID containing `../` -> `PERMISSION_DENIED`
