# Vouch

**Requests, properly reviewed.**

Vouch is a focused request review workspace. Creators draft, submit, and track requests. Reviewers read the full context and record a clear decision. Every role check, workflow transition, and payload is validated on the server — the interface only reflects what the rules already allow.

Built with Next.js (App Router), TypeScript, Tailwind CSS, and Zod, with an in-memory store for zero-setup local runs and Neon Postgres for persistent deployments.

**Live app:** [https://vouch-beta-rose.vercel.app](https://vouch-beta-rose.vercel.app)

---

## Screenshots

### Overview

Role-aware dashboard with the creator's next action, pipeline counts, drafts that need attention, and recent activity.

![Overview dashboard](docs/screenshots/overview.png)

### Saving a draft

Creating a request from the overview and saving it as a draft. The new draft appears immediately in "Needs your attention", the counts update, and a confirmation toast offers to open it.

![Overview after saving a draft](docs/screenshots/draft-saved.png)

### Create request

A focused dialog with character counters, shared Zod validation, and two clear paths: save a draft or submit for review right away.

![Create request dialog](docs/screenshots/create-request.png)

### Request board

A five-column board with pointer and keyboard drag-and-drop. Valid target columns light up while dragging; invalid ones dim. Drops use the same workflow rules as the API, with optimistic updates and rollback on failure.

![Drag-and-drop request board](docs/screenshots/board.png)

### Request detail and review

A detail sheet with description, review note, timeline, and metadata. Reviewers approve or reject with an optional note in a confirmation dialog; terminal requests are read-only.

![Request detail sheet with reviewer actions](docs/screenshots/request-detail.png)

### Command palette

`⌘K` / `Ctrl K` opens a searchable palette for requests, pages, creating a request, and switching the demo identity.

![Command palette](docs/screenshots/command-palette.png)

### Requests list

Search, status filters, and sorting over the requests this identity is allowed to see.

![Requests list](docs/screenshots/requests.png)

### Mobile

The shell, identity switcher, and all views are responsive.

<img src="docs/screenshots/mobile-overview.png" alt="Overview on a mobile viewport" width="320" />

---

## Setup

### Quick start

Requirements: Node.js 20.9 or newer (developed on Node 24) and npm.

```bash
git clone https://github.com/tasavvuf/vouch.git
cd vouch
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No environment variables, database, or extra services are needed. Data lives in the seeded in-memory store and resets when the server restarts. On the first visit the app starts a session as Maya Chen (Creator).

To check the project before running it:

```bash
npm test
npm run lint
npm run typecheck
```

### Optional: local Postgres persistence

To use persistent storage locally, copy `.env.example` to `.env.local`, set `DATABASE_URL` to a Neon Postgres connection string, and run `npm run db:setup` (see [Persistence](#persistence)). `.env.local` is ignored by git; only `.env.example` is committed.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict, no emit |
| `npm test` | Vitest suite (65 tests) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run db:setup` | Apply `db/schema.sql` and seed a Postgres database |

---

## Demo identities

Authentication is intentionally a **demo identity switcher**: a lightweight way to exercise the role rules without an external identity provider.

| Identity | Role | Title | Sees |
| --- | --- | --- | --- |
| Maya Chen (`usr_maya`) | Creator | Product Designer | Her own requests |
| Jonas Weber (`usr_jonas`) | Creator | Operations Manager | His own requests |
| Amara Okafor (`usr_amara`) | Reviewer | Finance Director | All requests |

- The first visit starts a session as Maya Chen automatically.
- Switch identities from the sidebar (desktop), the avatar in the top bar (smaller screens), the mobile navigation drawer, or the command palette.
- A session is a signed `HttpOnly`, `SameSite=Lax` cookie named `vouch_session` containing only the user id. The signature is HMAC-SHA256. **Role and ownership are always loaded from storage on the server**, never from the cookie or the request body.
- In production, `SESSION_SECRET` is required to sign cookies. In development a local fallback secret is used.

---

## Workflow

Vouch has five statuses. Three are terminal.

| From | To | Who is allowed |
| --- | --- | --- |
| Draft | Submitted | Creator who owns the request |
| Draft | Cancelled | Creator who owns the request |
| Submitted | Approved | Reviewer |
| Submitted | Rejected | Reviewer |
| Submitted | Cancelled | Creator who owns the request |
| Approved | — | Terminal; no transitions |
| Rejected | — | Terminal; no transitions |
| Cancelled | — | Terminal; no transitions |

Every transition is evaluated by one function, `evaluateTransition` in `src/lib/workflow.ts`. The API uses it to enforce rules; the board and detail sheet call `getAllowedTargets` from the same module to show valid drop targets and actions, so the interface and backend cannot drift apart.

Additional rules enforced by `RequestService`:

- Creators can only list and read their own requests. Reviewers can list and read every request, including drafts.
- Only Creators can create requests. Only the owning Creator can edit a draft.
- Drafts can only be edited while still in `Draft` (editing after submission returns `409 CONFLICT`).
- A review note is accepted only when moving to `Approved` or `Rejected`, and is trimmed; blank notes are stored as `null`.
- Unknown payload fields are rejected by strict Zod schemas, so clients cannot smuggle in `status`, `createdBy`, `reviewedBy`, or timestamps.
- Timestamps (`submittedAt`, `reviewedAt`, `reviewedBy`) are written by the server when the transition succeeds.

---

## API

All endpoints return JSON.

Success envelope:

```json
{ "data": { "...": "..." } }
```

Error envelope:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "A request cannot move from Approved to Rejected.",
    "details": {
      "from": "Approved",
      "to": "Rejected",
      "allowedTargets": []
    }
  }
}
```

### Status codes and error codes

| HTTP | `error.code` | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Payload or query fails Zod validation. `details.issues` lists `{ path, message }`. |
| 400 | `INVALID_JSON` | Request body is not valid JSON. |
| 401 | `UNAUTHENTICATED` | No valid session cookie on a protected endpoint. |
| 403 | `FORBIDDEN` | Wrong role or not the request owner. `details.reason` is `ROLE_NOT_ALLOWED` or `NOT_REQUEST_OWNER`. |
| 404 | `NOT_FOUND` | Request or demo identity does not exist. |
| 409 | `INVALID_TRANSITION` | The status graph does not allow this move. `details` includes `from`, `to`, and `allowedTargets`. |
| 409 | `CONFLICT` | Concurrent change: the request moved before the write was applied, or a draft was edited after submission. |
| 500 | `INTERNAL_ERROR` | Unexpected server failure. Details are logged server-side, not returned. |

### Endpoints

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/session` | Public | Returns `{ user, storage }`. `user` is `null` without a session; `storage` is `"memory"` or `"postgres"`. |
| `POST` | `/api/session` | Public | Body `{ userId }`. Sets the signed session cookie. `404` for an unknown identity. |
| `DELETE` | `/api/session` | Public | Clears the session cookie. |
| `GET` | `/api/users` | Public | Lists the demo identities. |
| `GET` | `/api/requests` | Session | Visible requests. Optional `status` (one of the five statuses) and `q` (case-insensitive title/description search, max 120 chars). |
| `POST` | `/api/requests` | Creator | Body `{ title, description }`. Creates a `Draft`. Returns `201` with a `Location` header. |
| `GET` | `/api/requests/:id` | Session | Owning Creator or any Reviewer. |
| `PATCH` | `/api/requests/:id` | Owning Creator | Body `{ title?, description? }` (at least one). Drafts only. |
| `POST` | `/api/requests/:id/transition` | Session | Body `{ to, note? }`. `to` is `Submitted`, `Approved`, `Rejected`, or `Cancelled`. `note` is only accepted for `Approved` / `Rejected`. |

Validation limits: title 1–120 characters, description 1–2000 characters, review note up to 500 characters. Strings are trimmed.

### Try it with curl

The server keeps state in memory by default, so these calls work against a fresh `npm run dev` without any setup.

```bash
BASE=http://localhost:3000

# 1. Start a demo session as Maya (Creator). The cookie jar stores the signed session.
curl -s -c cookies.txt -X POST $BASE/api/session \
  -H 'content-type: application/json' \
  -d '{"userId":"usr_maya"}'

# 2. Create a draft.
curl -s -b cookies.txt -X POST $BASE/api/requests \
  -H 'content-type: application/json' \
  -d '{"title":"New laptop","description":"Replace the aging laptop before the next quarter."}'
# -> 201 { "data": { "id": "req_...", "status": "Draft", ... } }

# 3. Edit the draft (use the id from step 2).
curl -s -b cookies.txt -X PATCH $BASE/api/requests/req_ID \
  -H 'content-type: application/json' \
  -d '{"title":"New laptop for design work"}'

# 4. Submit it for review.
curl -s -b cookies.txt -X POST $BASE/api/requests/req_ID/transition \
  -H 'content-type: application/json' \
  -d '{"to":"Submitted"}'

# 5. A Creator cannot approve their own request -> 403 FORBIDDEN.
curl -s -b cookies.txt -X POST $BASE/api/requests/req_ID/transition \
  -H 'content-type: application/json' \
  -d '{"to":"Approved"}'

# 6. Switch to Amara (Reviewer).
curl -s -c cookies.txt -X POST $BASE/api/session \
  -H 'content-type: application/json' \
  -d '{"userId":"usr_amara"}'

# 7. Approve with an optional note.
curl -s -b cookies.txt -X POST $BASE/api/requests/req_ID/transition \
  -H 'content-type: application/json' \
  -d '{"to":"Approved","note":"Approved. Order through the standard vendor."}'

# 8. Approved is terminal -> 409 INVALID_TRANSITION.
curl -s -b cookies.txt -X POST $BASE/api/requests/req_ID/transition \
  -H 'content-type: application/json' \
  -d '{"to":"Rejected"}'
```

Example error response for step 8:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "A request cannot move from Approved to Rejected.",
    "details": { "from": "Approved", "to": "Rejected", "allowedTargets": [] }
  }
}
```

---

## Persistence

Data access sits behind a small `VouchRepository` interface (`src/lib/repository/types.ts`) with two adapters:

- **Memory** (default when `DATABASE_URL` is unset): seeded with the demo identities and 10 starter requests. Zero setup; resets on restart. Ideal for local review and tests.
- **Neon Postgres** (when `DATABASE_URL` is set): uses `@neondatabase/serverless` over HTTP. Suits serverless hosting such as Vercel.

`RequestService` contains all business rules and knows nothing about HTTP or React. Both adapters implement the same contract. In the Postgres adapter, every transition is a single conditional `UPDATE ... WHERE id = $1 AND status = $2`, so concurrent transitions cannot both succeed; the losing request receives a `409 CONFLICT`.

### Database setup

```bash
cp .env.example .env.local
# Set DATABASE_URL to a Neon Postgres connection string, and a SESSION_SECRET.
npm run db:setup
```

`npm run db:setup` is idempotent:

1. Applies `db/schema.sql` (`CREATE TABLE IF NOT EXISTS`, indexes, check constraints).
2. Upserts the three demo identities.
3. Inserts the 10 starter requests only when their seed ids are missing. Existing rows — including anything you changed through the app — are left untouched.

Schema highlights in `db/schema.sql`:

- `users` and `requests` tables; statuses and roles constrained with `CHECK`.
- `reviewed_at`, `reviewed_by`, and `review_note` must be present for `Approved` / `Rejected` and absent for every other status.
- Length checks mirror the Zod limits (title ≤ 120, description ≤ 2000, note ≤ 500).

---

## Assumptions and design decisions

### Assumptions

- **Single workspace, three demo identities.** The brief focuses on role and workflow enforcement, so Vouch ships with a demo identity switcher rather than a full account system. The session module is the seam where a real identity provider would plug in.
- **Creators see only their own requests; Reviewers see everything.** Reviewers can read drafts so they have full workspace visibility, but they cannot act on drafts — only submitted requests can be approved or rejected.
- **Approved, Rejected, and Cancelled are final.** Cancelling is allowed from `Draft` or `Submitted` and nothing else. Re-submitting or reopening terminal requests is intentionally out of scope.
- **Draft editing and review notes are useful extensions.** The brief requires creating and submitting requests; editing drafts before submission and leaving an optional note with an approval or rejection make the review loop more realistic without complicating the state machine.
- **"Save and submit" is a convenience, not a new state.** The dialog creates the draft (`POST /api/requests`) and immediately transitions it to `Submitted` (`POST /api/requests/:id/transition`). Both calls are validated normally.
- **One review note per decision.** A note is optional, plain text, stored only with `Approved` or `Rejected`, and cannot be edited later because decisions are final.
- **No AI copy, emojis, or decorative noise.** Interface copy is plain and functional; status is communicated with labels, icons, and restrained color.

### Design decisions

- **Repository boundary with two interchangeable adapters.** `RequestService` depends on the `VouchRepository` interface, never on a database client. The app uses the in-memory adapter by default and switches to the Neon Postgres adapter automatically when `DATABASE_URL` is present, so local runs need zero setup while deployments persist data.
- **Server is the single source of truth.** Every payload is re-validated with strict Zod schemas and every role, ownership, and transition rule is enforced in `RequestService`/`workflow.ts`. The client calls the same `getAllowedTargets` helper only to decide which affordances to render; it never grants permissions.
- **One workflow graph shared by API and UI.** `ALLOWED_TRANSITIONS` and `TRANSITION_RULES` in `src/lib/workflow.ts` define every status edge and who may traverse it. Invalid transitions return `409 INVALID_TRANSITION`; wrong role or ownership returns `403 FORBIDDEN`. Role checks run before state checks so users get the more specific error.
- **Typed errors and consistent envelopes.** Route handlers are thin: parse JSON, validate, authenticate, call the service, serialize. Services raise `AppError` with a stable code and HTTP status, yielding `{ data }` on success and `{ error: { code, message, details? } }` on failure with `400/401/403/404/409/500` mapped as documented in [API](#api).
- **Signed demo cookie, database-loaded identity.** The `vouch_session` cookie is `HttpOnly`, `SameSite=Lax`, `Secure` in production, and HMAC-SHA256 signed. It carries only a user id; the server loads the role and ownership from storage on every request. `SESSION_SECRET` is required in production (a local fallback exists only for development).
- **Optimistic UI with rollback.** TanStack Query mutations (board drops, review decisions, draft edits) update the cached list immediately and roll back to the previous snapshot if the server rejects them. Mutations invalidate and refetch on settle so the client always converges to server state.
- **Board interaction.** `@dnd-kit/core` with a pointer distance threshold plus a keyboard sensor and live-region announcements. A dedicated drag handle keeps card bodies as normal buttons, valid lanes highlight and invalid lanes dim, and the drop is rejected client-side with the same message the API would return if the move is illegal.
- **Command palette with strict filtering.** `cmdk` in a Radix dialog, using a token-substring filter instead of the default fuzzy scorer so every search term must actually appear in the item's title, description, ID, status, or creator.
- **In-memory default for local evaluation.** No external services, migrations, or seed commands are required to try the app. Concurrent-safe writes are still enforced in the Postgres adapter with conditional `UPDATE ... WHERE id = $1 AND status = $2`.
- **Visual system and dependencies.** Near-black warm palette, charcoal surfaces, ivory text, and a restrained chartreuse accent; Instrument Serif for display headings, Instrument Sans for interface text, JetBrains Mono for labels and counters. UI primitives come from Radix, icons from Lucide, toasts from Sonner, and motion from Motion.

### Architecture

```
src/
  app/
    (workspace)/            Overview, Board, Requests pages (client views in a shared shell)
    api/                    Route handlers: thin HTTP layer over RequestService
    globals.css             Design tokens, base styles, motion keyframes
    layout.tsx              Fonts and metadata
  components/
    ui/                     Button, Avatar, Kbd, Skeleton, StatusBadge
    workspace/              Shell, provider, overview, board, list, dialogs, palette
  lib/
    auth/                   Signed session token and cookie helpers
    repository/             VouchRepository interface, memory and Postgres adapters
    requests/service.ts     All request business rules
    workflow.ts             Status graph, role rules, evaluateTransition, getAllowedTargets
    schemas.ts              Zod schemas shared by API validation and client forms
    domain.ts, errors.ts, http.ts, api-client.ts, seed.ts, utils.ts
db/schema.sql               Neon Postgres schema
scripts/db-setup.ts         Schema apply + idempotent seed
tests/                      Workflow matrix, service rules, schemas, session tokens
```

**Layering.** Route handlers parse JSON, validate with Zod, authenticate the cookie, and call `RequestService`. The service raises typed `AppError`s with an HTTP status and stable code; `handleRoute` serializes them into the error envelope. Validation schemas are shared with the client so forms catch mistakes early, but the server always re-validates.

**Single source of truth for the workflow.** `ALLOWED_TRANSITIONS`, `TRANSITION_RULES`, and `evaluateTransition` define the graph and who may traverse each edge. Role checks happen before state checks for approve/reject/submit/cancel, so a Creator trying to approve gets a clear `403` instead of a confusing state-machine error.

**Optimistic UI with server authority.** TanStack Query caches requests per identity. Moves on the board, status transitions in the detail sheet, and dialog saves update the cache immediately and roll back if the API rejects the change. After settling, the list is invalidated and refetched. If another tab or reviewer changed the request first, the server's `409` wins and the toast explains what happened.

**Drag-and-drop board.** Built with `@dnd-kit/core`: a pointer sensor with a small activation distance, a keyboard sensor with a custom coordinate getter that jumps between lanes, a drag overlay, and screen-reader announcements. Cards expose a dedicated drag handle so the card body stays a normal button that opens the detail sheet. Valid columns highlight and invalid columns dim using `getAllowedTargets`.

**Command palette.** `cmdk` inside a Radix dialog, with a strict token-substring filter (every search term must appear in the title, description, ID, status, or creator) so short queries do not match unrelated requests. `⌘K` / `Ctrl K` toggles it from anywhere.

**Visual system.** Near-black warm background, charcoal surfaces, ivory text, and a restrained chartreuse accent. Instrument Serif for display headings, Instrument Sans for interface text, JetBrains Mono for labels and counters. All interactive elements have visible focus states; dialogs, sheets, and menus use Radix primitives with custom motion.

**Next.js specifics.** Uses the App Router with Cache Components enabled. Workspace pages opt out of instant navigation validation (`export const instant = false`), and API routes that touch storage or cookies render per request. Data fetching happens in the client through TanStack Query against the JSON API.

### Trade-offs

- **Demo cookie auth** keeps the app self-contained but is not real authentication. Replacing `src/lib/auth` with a provider session is the natural next step.
- **In-memory default** means local data resets on restart. That is deliberate for a zero-setup demo; set `DATABASE_URL` for persistence.
- **Optimistic updates** make the board feel immediate; if a request fails, the cache rolls back to the previous snapshot and the server message is shown.
- **No realtime channel.** Other tabs or identities are picked up on refetch, after mutations, or on reload.

---

## Testing

```bash
npm test        # 65 Vitest tests
npm run lint
npm run typecheck
npm run build
```

The suite covers:

- `tests/workflow.test.ts` — the complete transition matrix: every status, target, role, and ownership combination, plus allowed-target calculation.
- `tests/service.test.ts` — visibility rules, creation and draft editing, role and ownership enforcement, note handling, timestamps, concurrent-change conflicts, and error codes/statuses.
- `tests/schemas.test.ts` — strict payload validation, length limits, note-only-on-review, invalid IDs and query filters.
- `tests/session.test.ts` — token signing, tamper rejection, and expiry of malformed tokens.

---

## Deployment

Vercel is the recommended host; the app is a standard Next.js build with no background workers or extra services.

### Deployed instance

The live app at [https://vouch-beta-rose.vercel.app](https://vouch-beta-rose.vercel.app) runs on Vercel (project `vouch` under the `itz-dev-tasavvufs-projects` team) backed by Neon Postgres (`aws-ap-southeast-2`):

- The Vercel project is connected to `github.com/tasavvuf/vouch`, so every push to `main` triggers a production deployment.
- `DATABASE_URL` and `SESSION_SECRET` are stored as sensitive environment variables for Production and Preview.
- The database schema and seed data were applied once with `npm run db:setup`; the endpoint reports `"storage": "postgres"`.

### Deploying your own copy

1. Create a Neon Postgres project (or use an existing one) and copy its connection string.
2. Apply the schema and seed data locally:

   ```bash
   DATABASE_URL='postgresql://...' npm run db:setup
   ```

3. Set environment variables in Vercel for Production and Preview:
   - `DATABASE_URL` — Neon connection string (pooled endpoint works; `sslmode=require`).
   - `SESSION_SECRET` — a long random string, for example `openssl rand -hex 32`.
4. Deploy from the repository or with the Vercel CLI. Without `DATABASE_URL`, the deployment still runs using in-memory storage, but data will not persist between serverless instances; without `SESSION_SECRET` in production, session requests fail until it is set.

Local production check:

```bash
npm run build
npm run start
```

---

## Known limitations

- Demo identity switching replaces real sign-in; anyone with the app URL can switch between the three identities.
- The request list is not paginated. It is comfortable for a demo-sized workspace; large workspaces would add cursor pagination and server-side sorting.
- Review notes are plain text and cannot be edited after the decision is recorded, consistent with decisions being final.
- No email or push notifications; status changes are visible when the workspace refetches.
