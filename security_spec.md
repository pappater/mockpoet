# Security Specification for mockpoet Firestore

## 1. Data Invariants
- Every `/users/{userId}` document belongs exclusively to `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`) on writes.
- Every `/users/{userId}/private/preferences` subcollection document requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid`.
- PII (`email`, `digestEmail`) is isolated inside `/users/{userId}/private/{docId}` (`docId == 'preferences'`) and is strictly unreadable and unmodifiable by any user other than the owner.
- `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- No `list` queries are permitted on `/users` or `/users/{userId}/private`, preventing account enumeration or email scraping.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated `get` on `/users/uid1/private/preferences` -> `PERMISSION_DENIED`
2. Cross-user `get` (`uid2` reading `/users/uid1/private/preferences`) -> `PERMISSION_DENIED`
3. Collection `list` on `/users` or `/users/uid1/private` -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true` or `extraField: "x"`) on `create` or `update` -> `PERMISSION_DENIED`
5. Identity spoofing (`ownerId: "uid2"` while signed in as `uid1`) -> `PERMISSION_DENIED`
6. Unverified email account (`email_verified: false`) writing `/users/uid1` -> `PERMISSION_DENIED`
7. Oversized path variable (`docId` > 128 chars or `docId != "preferences"`) -> `PERMISSION_DENIED`
8. Type/range poisoning (`notificationIntervalMinutes: "fast"` or `999999`) -> `PERMISSION_DENIED`
9. Unbounded or poisoned `notificationContentTypes` array (`["evil"]` or > 4 items) -> `PERMISSION_DENIED`
10. Client-forged timestamp (`createdAt` or `updatedAt != request.time`) -> `PERMISSION_DENIED`
11. Mutating immutable `ownerId` or `createdAt` on `update` -> `PERMISSION_DENIED`
12. Orphaned subcollection write without parent `/users/{uid}` document -> `PERMISSION_DENIED`
