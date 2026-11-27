# Security Specification — Family Music Night

## 1. Data Invariants
1. **Verified Identity**: Only authenticated users with `request.auth.token.email_verified == true` may read or write any room, player, or submission document.
2. **Host Authority**: Only the creator (`hostUid == request.auth.uid`) may update room status, advance rounds, or edit puzzles in lobby.
3. **Terminal State Lock**: Once `rooms/{roomId}.status == 'finished'`, neither the room nor its player scores may be modified.
4. **Master Gate Membership**: Players and submissions cannot exist without a valid parent `rooms/{roomId}` document; submissions require the player document to exist atomically (`existsAfter`) and the room to be actively `'playing'` on `currentRound == incoming().roundIndex`.
5. **Anti-Cheat Scoring**: Players can only create their own player doc with `score == 0`, cannot self-assign `isHost: true` unless they are the room's `hostUid`, can only increment their own score by at most `1000` points per round, and cannot edit submitted answers.
6. **Zero PII Exposure**: No email, phone, or address fields exist in `/rooms`, `/players`, or `/submissions`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unverified Email Spoof**: Authenticated user with `email_verified: false` creating `/rooms/ABC123`.
2. **Identity Spoofing on Room Create**: User A creating `/rooms/ABC123` with `hostUid: "userB"`.
3. **Shadow Field Injection on Room Create**: Valid room create payload plus ghost field `isAdmin: true`.
4. **Non-Host Room Hijack**: Player B attempting to update `/rooms/ABC123` `status` to `'reveal'`.
5. **Terminal State Mutation**: Host attempting to update `/rooms/ABC123` after `status == 'finished'`.
6. **ID Poisoning**: Attempting to create `/rooms/invalid-lowercase-id-with-1kb-garbage`.
7. **Privilege Escalation (Self-Assigned Host)**: Player B joining `/rooms/ABC123/players/userB` with `isHost: true`.
8. **Pre-Loaded Score Cheat on Join**: Player B creating `/rooms/ABC123/players/userB` with `score: 9999`.
9. **Score Inflation Value Poisoning**: Player B updating own score from `500` to `5000` (+4500 in one write).
10. **Client Timestamp Forgery**: Creating a submission with a backdated client timestamp instead of `request.time`.
11. **Wrong-Round / Post-Reveal Submission**: Submitting an answer for `roundIndex: 0` when room `status == 'reveal'` or `currentRound == 1`.
12. **Submission Tampering / Points on Wrong Answer**: Updating an existing submission OR creating a submission with `isCorrect: false, pointsAwarded: 950`.
