# Security Specification for mockpoet Firestore

## 1. Data Invariants
- Every `/users/{userId}` document belongs exclusively to `request.auth.uid == userId` with a verified email (`request.auth.token.email_verified == true`) on writes.
- Every `/users/{userId}/private/preferences` subcollection document requires the parent `/users/{userId}` document to exist and belong to `request.auth.uid`.
- Every `/users/{userId}/wordSearch/{puzzleDate}` document uses a strict `YYYY-MM-DD` document ID matching `puzzleDate`, binds `ownerId == request.auth.uid`, and requires parent `/users/{userId}` ownership (`isParentAccountOwner`).
- PII (`email`, `digestEmail`) is isolated inside `/users/{userId}/private/{docId}` (`docId == 'preferences'`) and is strictly unreadable and unmodifiable by any user other than the owner.
- `ownerId`, `puzzleDate`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
- List queries are disabled on `/users` and `/users/{userId}/private`; `/users/{userId}/wordSearch` list queries require `isOwner(userId) && isParentAccountOwner(userId) && resource.data.ownerId == request.auth.uid`.

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated `get` on `/users/uid1/private/preferences` or `/users/uid1/wordSearch/2026-12-07` -> `PERMISSION_DENIED`
2. Cross-user `get` or `list` (`uid2` reading `/users/uid1/wordSearch`) -> `PERMISSION_DENIED`
3. Collection `list` on `/users` or `/users/uid1/private` -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true` or `extraField: "x"`) on `create` or `update` -> `PERMISSION_DENIED`
5. Identity spoofing (`ownerId: "uid2"` while signed in as `uid1`) -> `PERMISSION_DENIED`
6. Unverified email account (`email_verified: false`) writing `/users/uid1` or `/users/uid1/wordSearch/2026-12-07` -> `PERMISSION_DENIED`
7. Malformed or mismatched `puzzleDate` ID (`"../evil"` or document field `puzzleDate != path puzzleDate`) -> `PERMISSION_DENIED`
8. Type/range poisoning (`totalWords: 999`, `elapsedSeconds: -5`, or `notificationIntervalMinutes: 999999`) -> `PERMISSION_DENIED`
9. Unbounded or non-string array poisoning (`foundWords` > 16 items or `foundWords[0]` not string / > 24 chars) -> `PERMISSION_DENIED`
10. Client-forged timestamp (`createdAt` or `updatedAt != request.time`) -> `PERMISSION_DENIED`
11. Mutating immutable `ownerId`, `puzzleDate`, or `createdAt` on `update` -> `PERMISSION_DENIED`
12. Orphaned subcollection write without parent `/users/{uid}` document -> `PERMISSION_DENIED`
