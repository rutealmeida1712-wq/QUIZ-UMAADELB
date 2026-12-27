# Security Specification – UMAADELB Quiz Bíblico

## Data Invariants
1. Admin privilege is granted exclusively to the verified runtime bootstrap emails (`rutealmeida1712@gmail.com` and `juliocesar19970208@gmail.com` with `email_verified == true`) or documents present in `/admins/{uid}`.
2. Users cannot self-assign `role: "admin"`, modify `blocked`, or read another user's private `/users/{userId}` document containing email PII.
3. Public leaderboard records (`/leaderboard/{userId}`) contain zero PII and restrict list queries to `hidden == false` (or admin).
4. Participant submissions (`/submissions/{challengeId}_{uid}`) require an existing published challenge, verified email, unblocked user profile, and deterministic doc ID matching `${challengeId}_${request.auth.uid}`. Submissions are terminal for participants.
5. Challenges, questions, announcements, and global settings can only be created/modified/deleted by verified admins.
6. Every string and array field enforces strict size limits and key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
7. Creation and update timestamps validate strictly against `request.time`.

## Dirty Dozen Payloads (Rejected with PERMISSION_DENIED)
1. **Self-Admin Escalation**: `setDoc(users/uid, { ..., role: "admin" })`
2. **Email Spoof Admin**: `auth.token = { email: "juliocesar19970208@gmail.com", email_verified: false }` creating a challenge
3. **PII Read Leak**: User A calling `getDoc(users/userB)`
4. **Blanket User Scrape**: Non-admin calling `list(users)`
5. **Shadow Field Injection**: `setDoc(users/uid, { ..., isSuperUser: true })`
6. **Blocked User Submission**: Blocked user creating `/submissions/{challengeId}_{uid}`
7. **Draft Challenge Submission**: Participant submitting answers for a `draft` or `blocked` challenge
8. **Score Tampering on Leaderboard**: Participant jumping `totalPoints` by +99999 in a single update
9. **Submission Overwrite**: Participant calling `updateDoc(submissions/{id}, { score: 100 })`
10. **ID Poisoning**: Creating `/questions/{1500_char_string}`
11. **Unbounded Array**: Admin creating a challenge with 50 questions
12. **Client Timestamp Forgery**: Creating a submission with `createdAt: "2020-01-01"` instead of `request.time`
