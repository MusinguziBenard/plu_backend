# PLU Backend — Neon Migration

People's Liberation Uganda (PLU) backend migrated from Supabase + Cloudinary to **Neon**.

## Services used

| Capability        | Provider              | Notes |
|-------------------|-----------------------|-------|
| Postgres          | Neon                  | Sequelize + `pg` |
| Object Storage    | Neon (S3-compatible)  | Private bucket `uploads`, presigned URLs |
| Auth              | Phone + password (bcrypt) with JWT access/refresh tokens | `JWT_SECRET` |

## Setup

1. Copy `.env` values (already filled for this project).
2. `npm install`
3. `npm run dev` (or `npx ts-node server.ts`)

## Key changes from Supabase era

- **Uploads** no longer use Cloudinary. Files go to Neon Object Storage. The DB stores the **object key**; clients request a short-lived signed URL via `GET /upload/signed-url?key=...`.
- **Auth** is self-contained: `/auth/join`, `/auth/login`, `/auth/refresh`, `/auth/me`, `/auth/change-password`. Passwords are bcrypt-hashed in `users.password_hash`; tokens are HS256 JWTs signed with `JWT_SECRET`. No Supabase.
- `DATABASE_URL` points at the Neon pooled endpoint.

## Important endpoints for media

- `POST /upload/avatar` (multipart, auth required) → returns `{ key, url, expiresIn }`
- `GET /upload/signed-url?key=avatars/...` → fresh presigned GET URL

## Testing Object Storage

```bash
npx ts-node scripts/test-s3.ts
```

## Next steps (auth)

Mobile client: `POST /auth/login` returns `{ token, refreshToken, user }`. Send `Authorization: Bearer <token>`; when it expires, `POST /auth/refresh` with `{ refreshToken }`.

## Project IDs

- Project: `nameless-poetry-58725700` (`plu_back`)
- Branch: `br-jolly-bread-bhiw9z3m` (production)
- Region: AWS Europe Central 1 (Frankfurt)


## Testing

See `postman/README.md` — a full Postman/Newman suite covering every route.

---

## 2026-12-20 Updates (Realtime + BUBU Ads + User Control)

### Pure WebSocket only
Socket.IO is configured with `transports: ['websocket']` and `allowUpgrades: false`.  
**No HTTP long-polling.** This prevents battery/memory drain on mobile clients.

Clients **must** connect with WebSocket only, e.g.:
```js
io(url, { transports: ['websocket'], upgrade: false })
```

### BUBU Adverts (Buy Uganda Build Uganda)
Admin-managed promotional banners for apps, software, products, services.

| Method | Path | Who | Description |
|--------|------|-----|-------------|
| GET | `/api/adverts` | Anyone | List currently live banners (priority DESC) |
| POST | `/api/adverts/:id/click` | Anyone | Record a click |
| POST | `/api/adverts/:id/impression` | Anyone | Record an impression |
| GET | `/api/adverts/admin/all` | Admin | All adverts (incl. inactive) |
| POST | `/api/adverts` | Admin | Create banner |
| PATCH | `/api/adverts/:id` | Admin | Update banner |
| DELETE | `/api/adverts/:id` | Admin | Delete banner |

**Realtime events** (broadcast):
- `advert_created` / `advert_updated` / `advert_deleted`
- Admin room also receives `admin_advert_*` variants

Client can `socket.emit('join_adverts')` if desired.

### User suspension
Users now have `status: 'active' | 'suspended'` (default `active`).

| Method | Path | Description |
|--------|------|-------------|
| PATCH | `/api/user/admin/:userId/suspend` | Suspend (blocks all authenticated requests) |
| PATCH | `/api/user/admin/:userId/unsuspend` | Reinstate |

Suspended users receive `403 ACCOUNT_SUSPENDED` on any protected route.  
Realtime: `account_suspended` / `account_unsuspended` / `force_disconnect`.

Existing admin endpoints (role change, delete) remain unchanged and fully functional.

### Integrity
All previous routes, models, socket events, and cascade-delete logic are preserved.
