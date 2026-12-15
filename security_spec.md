# SignalReach Security Specification (Phase 2)

## 1. Data Invariants

1. **Strict Ownership**: Every document in `/senderProfiles/{profileId}` belongs exclusively to `userId == request.auth.uid`. No user may read, list, create, update, or delete another user's profile.
2. **Verified Identity for Writes**: All write operations (`create`, `update`, `delete`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Identity & Audit Fields**: `id`, `userId`, and `createdAt` can never change after document creation.
4. **Server-Authoritative Timestamps**: `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and every update.
5. **Strict Schema & Bounds**: No unknown shadow keys are permitted; every string field enforces explicit `minLength`/`maxLength` boundaries matching `firebase-blueprint.json`, and `profileId` must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Malicious Payload / Operation | Expected Result |
|---|---------------|-------------------------------|-----------------|
| 1 | Unauthenticated Read | `GET /senderProfiles/prof_1` with `auth == null` | `PERMISSION_DENIED` |
| 2 | Cross-User Read | `GET /senderProfiles/prof_victim` as `uid: "attacker"` | `PERMISSION_DENIED` |
| 3 | Unfiltered List Scrape | `LIST /senderProfiles` without `where('userId', '==', uid)` | `PERMISSION_DENIED` |
| 4 | Identity Spoofing on Create | `CREATE` with `userId: "victim_uid"` while signed in as `attacker` | `PERMISSION_DENIED` |
| 5 | Unverified Email Write | `CREATE` with `auth.token.email_verified == false` | `PERMISSION_DENIED` |
| 6 | Shadow Field Injection | `CREATE` including extra key `"isAdmin": true` | `PERMISSION_DENIED` |
| 7 | Path ID Poisoning | `CREATE /senderProfiles/invalid..$id` or 500-char ID | `PERMISSION_DENIED` |
| 8 | Mismatched Body ID | `CREATE /senderProfiles/prof_1` with `data.id: "prof_2"` | `PERMISSION_DENIED` |
| 9 | Oversized Value Poisoning | `UPDATE` with `valueProposition` > 1500 chars | `PERMISSION_DENIED` |
| 10 | Immutable Owner Transfer | `UPDATE` modifying `userId` to another UID | `PERMISSION_DENIED` |
| 11 | Client-Spoofed Timestamp | `CREATE` or `UPDATE` with backdated `updatedAt` != `request.time` | `PERMISSION_DENIED` |
| 12 | Cross-User Delete | `DELETE /senderProfiles/prof_victim` as `uid: "attacker"` | `PERMISSION_DENIED` |
