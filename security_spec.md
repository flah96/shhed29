# Sudnoya Security Specification

## 1. Data Invariants
- Only verified Google/Email accounts with exact email `flahaljamry2@gmail.com` (`request.auth.token.email_verified == true && request.auth.token.email == 'flahaljamry2@gmail.com'`) OR verified OTP authentication with exact number `+249967455555` (`request.auth.token.firebase.sign_in_provider == 'phone' && request.auth.token.phone_number == '+249967455555'`) can write, update, delete, or read draft content.
- Public visitors can ONLY read `settings/public`, `sections`, and documents in `listings` where `status == 'published'`.
- `sections` is publicly readable (`get`, `list`) and strictly admin-only for `create`, `update`, and `delete`.
- `feedSources` is strictly admin-only (`get`, `list`, `create`, `update`, `delete`) to protect private feed URLs.
- Optional `sectionId` (`string`, max 100 chars) links `feedSources` and `listings` to an admin-defined section.
- Every document ID matches `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
- Every `create` enforces exact required and allowed keys (`hasAll` + `hasOnly`). Every `update` invokes `isValid[Entity]`, enforces `affectedKeys().hasOnly(...)`, preserves immutable `createdAt`, and enforces `updatedAt == request.time`.
- All image/external/feed/video URLs must be empty or start with `https://` and stay within length limits (`<= 500`).
- `mediaUrls` array is strictly bounded (`size() <= 8`).

## 2. The "Dirty Dozen" Attack Payloads (All Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/listings/test-1` or `/sections/test-1`.
2. Signed-in non-admin user (`other@gmail.com`, `email_verified: true`) creating a section or feed source.
3. Email spoof attack (`flahaljamry2@gmail.com` with `email_verified: false`) updating `/settings/public`.
4. Public visitor reading a `draft` listing directly via `get`.
5. Public visitor listing `/listings` without `where('status', '==', 'published')`.
6. Public visitor reading or listing `/feedSources`.
7. Shadow field injection: admin creating a listing with extra field `isAdmin: true`.
8. Value poisoning: admin updating listing `title` with a 5000-character string.
9. ID poisoning: admin creating `/sections/` with a 200-character or invalid-char ID.
10. Temporal forgery: admin creating a listing with a past `createdAt` instead of `request.time`.
11. XSS URL injection: admin adding `javascript:alert(1)` in `externalUrl`, `imageUrl`, `videoUrl`, or `feedUrl`.
12. Deleting `/settings/public`.
