# PLU Postman test suite

`PLU_Backend_Full_Test.postman_collection.json` — 191 requests / 206 assertions covering every route
(auth, users, posts, likes, comments, views, saved, follows, blocks, DMs + group chat, notifications,
events, polls, reports, tags, invites, preferences, upload, calls, TURN, AI) with happy paths and
failure cases (401/403/400/404). Verified against a real local Postgres + S3 with Newman: 0 failures.

## Run it
1. Import the collection into Postman.
2. Open the collection → **Variables** → set `baseUrl`
   (`http://localhost:3000` or `https://<your-service>.onrender.com`).
3. Right-click the collection → **Run collection** → keep the order → **Run**.
   - Put `test-avatar.png` in Postman's working directory (Settings → General → Working directory)
     or pick it when the Upload request asks. Newman: `newman run ... --working-dir postman`.
   - Each run registers fresh users (random phones) and deletes them at the end, so it is repeatable.

## Admin tests (one-time setup)
Admin routes need a real admin. The collection registers `adminPhone` (`+256700999999`) as a normal
user on the first run. Promote it once in the Neon SQL editor, then re-run:

```sql
UPDATE users SET role = 'admin' WHERE phone = '+256700999999';
```

Without this the admin-only steps are **skipped** (not failed). Change `adminPhone` / `adminPassword`
in the collection variables before running against production, and delete this test admin afterwards.

## Notes
- Upload needs the `AWS_*` / `NEON_BUCKET` variables on the server; TURN needs TURN credentials
  (the TURN request accepts 500/503 when they are not configured).
- `/api/ai/chat` returns a fallback message when no AI keys are set (still a pass).
- Do not run this against production with real data unless you are happy with test users being created
  (they are deleted at the end, but notifications/admin broadcasts are real).
