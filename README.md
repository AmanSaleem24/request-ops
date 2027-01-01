# ServOps

## Project overview

ServOps is a service request intake and operations console. Customers submit requests without an account; approved staff review the queue, assign providers, advance requests through a defined workflow, and inspect the resulting audit history.

- **Live app:** [request-ops-flame.vercel.app](https://request-ops-flame.vercel.app/) (homepage verified reachable)
- **Source:** [github.com/AmanSaleem24/request-ops](https://github.com/AmanSaleem24/request-ops)
- **Engineering rationale:** [DECISIONS.md](DECISIONS.md)

## Features

### Public request submission

- `/request` collects name, Indian mobile number, service, city, area, preferred date, language (English or Hindi), and optional notes. Service choices are plumbing, electrical, cleaning, and AC repair.
- React Hook Form and Zod validate the form before submission. The server validates the same payload again and returns field errors when needed.
- A successful submission creates a `NEW` request and its initial status event in one transaction, then shows the request ID. Loading and save-failure states are visible.

### Staff authentication and authorization

- Clerk provides the sign-in flow at `/staff/sign-in`. A session alone does not grant console access: the verified Clerk user ID must map to an active, pre-approved `Staff` row.
- Protected pages and APIs call `requireStaff()`. Unauthenticated API calls return `401`; signed-in users without active staff approval receive `403`.
- Staff approval is performed by a trusted provisioning script, not by public sign-up.

### Staff request management

- `/staff` shows requests newest first, with name/phone search, status, service, city, and area filters, and 20-row pagination.
- `/staff/requests/[id]` shows customer details, notes, current status, provider, and history. The console includes responsive layouts and loading, empty, error, and retry states.

### Provider assignment and reassignment

- Staff can assign an active provider whose service matches the request while its status is `NEW`, `CONTACTED`, or `MATCHED`. Location is a preference, not an eligibility rule. Staff confirm each choice.
- Staff can change to another eligible provider. Re-selecting the current provider is rejected. Each successful choice adds an `Assignment` row, preserving earlier assignments.

### Request status workflow

- The server permits only `NEW → CONTACTED → MATCHED → CLOSED`, one step at a time. `MATCHED` requires an assignment; `CLOSED` cannot be reopened or assigned again.
- Assigning a provider does not change status. Staff explicitly confirm each status step; closing a request asks for confirmation.

### Activity timeline and audit history

- Request creation and status changes are stored as `StatusEvent` rows; provider changes are stored as `Assignment` rows. The detail page combines them into one newest-first timeline with actor, timestamp, and expandable event details.
- Request status changes and their audit inserts are atomic. Assignment and status mutations use PostgreSQL row locks to recheck rules against current data.

### Security and data integrity

- Staff endpoints verify Clerk identity and staff approval on the server. Staff mutations require a same-origin browser source, strict JSON bodies, and a 1 KiB body limit; public submission has a 16 KiB limit.
- The application uses a restricted PostgreSQL runtime role. Foreign keys, enum types, indexes, and SQL `CHECK` constraints complement application validation. PostgreSQL row-level security is **not** enabled; see [Security](#security) and [DECISIONS.md](DECISIONS.md#authentication-and-authorization).

### Five stretch features

| Feature | What staff or customers see | Server behavior |
| --- | --- | --- |
| Status dashboard | Four linked cards for `NEW`, `CONTACTED`, `MATCHED`, and `CLOSED` on `/staff` | Protected database aggregation; empty statuses display zero |
| Public rate limiting | A friendly retry message that keeps form values | Default: five valid submissions per identity in ten minutes. Excess attempts return `429` and `Retry-After` without a request or audit event; store failure returns `503` |
| Duplicate warning | A restrained notice on request detail with protected links to up to 20 related requests | Matches normalized phone, service, and a configurable window (24 hours by default); never rejects or merges requests |
| Provider suggestions | Eligible choices ordered by same area, same city, preferred language, then name/ID, with a reason for each | Existing active-provider, service, status, and assignment checks still apply; no automatic assignment |
| CSV export | **Export CSV** on the staff listing | Uses all applied status, service, city, area, and name/phone filters across pages; protected, streamed in 200-row batches, escaped, and guarded against spreadsheet formulas |

CSV columns are request ID, customer name, phone, service, city, area, preferred date, preferred language, status, current provider, creation time, and update time.

## Tech stack

| Technology | Role |
| --- | --- |
| Next.js 16 App Router, React 19, TypeScript | Pages, server rendering, client interactions, API routes, and typed application code |
| PostgreSQL | Relational records, constraints, transactions, and row locking |
| Prisma 7, `@prisma/adapter-pg`, `pg` | Schema, migrations, generated client, and PostgreSQL access |
| Clerk | User authentication and session verification |
| React Hook Form, Zod, `@hookform/resolvers` | Form state and shared request validation |
| CSS Modules, Tailwind CSS 4 | Component styling and utility CSS |
| Node.js test runner | Unit, API-handler, and PostgreSQL integration tests |

## Architecture

App Router pages provide the public intake (`/`, `/request`) and staff console (`/staff`, `/staff/requests/[id]`, `/staff/sign-in`). API routes under `/api/requests` and `/api/staff/*` handle submission, listing, detail retrieval, provider assignment, and status changes.

```text
Public browser → /request → POST /api/requests → Zod → Prisma transaction
                                                  └→ Request + initial StatusEvent
Staff browser → Clerk session → requireStaff() → active Staff row
                                      └→ /staff pages and /api/staff/*
                                           └→ Prisma runtime role → PostgreSQL
                                                ├→ Request ↔ Assignment ↔ Provider, Staff
                                                └→ Request ↔ StatusEvent ↔ Staff
```

Server pages perform the initial staff data read after authorization. Client components manage form state, filters, provider/status controls, and refresh feedback; API routes revalidate and authorize every mutation. Business rules live in `lib/`, database access goes through Prisma, and a separate trusted CLI provisions staff and database privileges. `Assignment` and `StatusEvent` are separate audit streams linked to `Request`; `Staff` identifies the actor when one exists.

## Getting started

### Prerequisites and environment

Use Node.js 24, npm, a dedicated PostgreSQL database, and a Clerk application. The database administrator must be able to create roles and grant/revoke privileges. Do not use a shared or production database for local setup or fixture tests.

```bash
npm ci
cp .env.example .env
cp .env.admin.example .env.admin
cp .env.local.example .env.local
```

Fill the example values before running setup:

| File | Variable | Purpose |
| --- | --- | --- |
| `.env` | `APP_DATABASE_URL` | Restricted application database login; **not** the owner URL |
| Runtime environment | `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_SECONDS` | Optional positive integers; default `5` and `600` seconds |
| Runtime environment | `RATE_LIMIT_TRUSTED_IP_HEADER`, `RATE_LIMIT_HASH_SECRET` | Optional trusted ingress IP header (`x-real-ip` or `x-vercel-forwarded-for`) and required server-only HMAC secret when that header is set |
| Runtime environment | `DUPLICATE_WINDOW_HOURS` | Optional positive integer, default `24` (maximum `720`) |
| `.env.admin` | `DATABASE_URL` | Owner/admin login for migrations, seed, role and staff provisioning; never a runtime/Vercel variable |
| `.env.admin` | `SEED_STAFF_EMAIL`, `SEED_STAFF_PASSWORD` | Seeded staff row; the password is a legacy hash input and is **not** a Clerk login password |
| `.env.local` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk browser key and server secret respectively |
| `.env.local` | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Set to `/staff/sign-in` as in the example |
| Command environment | `CLERK_USER_ID` | Verified Clerk user to link through the staff-provisioning CLI |

`DATABASE_URL` and `APP_DATABASE_URL` must target the same database but use different users. During role provisioning their host and database path must match exactly. Put a chosen, long password and a lowercase role name such as `servops_runtime` in `APP_DATABASE_URL`; `db:provision-runtime` creates or rotates that role. Use a direct database endpoint for migrations and provisioning. A runtime pooler endpoint may be configured afterward for the same role and database. Keep secrets out of Git and do not place the administrator URL in `.env` or `.env.local`.

### Database and staff setup

```bash
npx prisma migrate deploy
npm run db:provision-runtime
npx prisma db seed
```

| Setup step | Result |
| --- | --- |
| `npx prisma migrate deploy` | Creates the core schema, `RateLimitBucket`, and the composite Request index on phone, service, and creation time |
| `npm run db:provision-runtime` | Revokes broad `PUBLIC` table access; grants the restricted role only required rights, including access to `RateLimitBucket`; installs the provider-lock function. Rerun after schema changes |
| `npx prisma db seed` | Upserts one Staff row, four providers, three requests, and initial status events without overwriting existing seed rows |

Provider already has an explicit `language` field, so suggestions require no provider-column migration. Some managed database owners cannot rotate an existing role password; provisioning retains a checked role in that case. Verify that `APP_DATABASE_URL` still connects.

| Rate-limit deployment mode | Identity and result |
| --- | --- |
| Trusted proxy configured | The ingress **overwrites** `x-real-ip` or `x-vercel-forwarded-for`; set `RATE_LIMIT_TRUSTED_IP_HEADER` and a long, server-only `RATE_LIMIT_HASH_SECRET`. The app stores an HMAC of a single validated IP, never the raw address |
| No trusted header configured | All callers share one conservative global bucket |
| Configured header missing or ambiguous | Submission fails closed with `503`; do not forward client-supplied header values unchanged |

The PostgreSQL rate-limit store needs no new paid service. Schedule administrator cleanup of old buckets. With the default ten-minute window, an example query is:

```sql
DELETE FROM "RateLimitBucket"
WHERE "window" < floor(extract(epoch from now()) / 600)::bigint - 144;
```

Adjust the divisor if `RATE_LIMIT_WINDOW_SECONDS` changes.

In Clerk, configure the application keys, enable the intended staff sign-in method, and create a user with a **verified primary email** matching an active `Staff.email`. The seeded email can be used for this match; other staff rows must be created through a trusted administrator process. Then link the Clerk identity:

```bash
CLERK_USER_ID=user_your_clerk_id npm run staff:provision
npm run dev
```

The CLI reads the Clerk secret and administrator URL locally, refuses inactive or conflicting staff mappings, and does not use `SEED_STAFF_PASSWORD` to authenticate. Open [http://localhost:3000](http://localhost:3000), submit a request at `/request`, and sign in at `/staff/sign-in`.

## Request lifecycle

| Current | Allowed next step | Additional rule |
| --- | --- | --- |
| `NEW` | `CONTACTED` | Staff has contacted the customer |
| `CONTACTED` | `MATCHED` | At least one provider assignment must already exist |
| `MATCHED` | `CLOSED` | Staff confirms completion |
| `CLOSED` | None | Terminal; no assignment or reopening |

The API enforces the next-step rule even if a client sends a different status. Assignment is a separate action because selecting a provider does not establish that customer contact or matching has been completed. Assignment can occur before `CONTACTED`; the explicit status action remains the source of workflow progress.

## Testing

```bash
npm test                       # unit and handler tests; database tests are skipped
RUN_DB_INTEGRATION=1 npm test  # includes PostgreSQL tests on a dedicated test database
npx prisma validate
npx tsc --noEmit
npm run lint
npm run build                  # Prisma generate + Next.js production build with webpack
git diff --check
```

Use an isolated Neon branch or dedicated test database for PostgreSQL integration tests. Migrate it and provision its restricted role first; point `.env.admin` and `.env` at that same database. The suite uses and removes its own fixture rows. Never point it at production.

| Check | Verified result |
| --- | --- |
| `npm test` | 74 passed; 5 database tests skipped by design |
| `RUN_DB_INTEGRATION=1 npm test` | 79 passed against the configured Neon database, including role permissions, concurrent rate-limit increments, duplicate matching, rollback, and competing writes |
| Local `curl` check of `POST /api/requests` | Five valid submissions returned `201`; the sixth returned `429` with `RATE_LIMITED` and a valid `Retry-After` header |
| Database check after `curl` | Exactly five `NEW` requests and five initial status events; test-owned rows and rate-limit bucket were removed afterward |

The `curl` check used a test-only trusted IP header. It does not establish that a deployed ingress overwrites client-supplied headers. A manual deployed check should cover that header policy, approved and denied staff access, dashboard counts, duplicate links, provider ordering, filtered CSV, assignment, status changes, and the activity timeline.

## Security

Clerk verifies the session; `requireStaff()` resolves its user ID to an active Staff row before protected data access. `proxy.ts` redirects unauthenticated page visits early, but protected pages and API handlers perform their own authorization. APIs return private, non-cacheable staff responses and do not return raw database errors to clients.

The runtime role can read operational tables and only selected Staff columns, insert Requests and audit rows, and update only `Request.status`/`updatedAt`. It cannot edit Staff or Provider, delete Requests, or update/delete audit history. A narrow administrator-owned function takes a provider row lock without granting Provider UPDATE. Input schemas reject extra fields, mutation endpoints check origin/referer, and byte limits are enforced while reading request bodies. Transactions keep the request and its audit records together.

This is **server-side authorization plus least-privilege database access, not PostgreSQL RLS**. One runtime credential serves the application: a compromised server or runtime credential could read customer data and insert forged audit records. The database does not independently verify a Clerk user or enforce the complete state machine. See [DECISIONS.md](DECISIONS.md#authentication-and-authorization) for the trust boundary.

## Deployment

The live homepage is reachable at [https://request-ops-flame.vercel.app/](https://request-ops-flame.vercel.app/). The deployed environment variables and a production staff workflow have not been verified for this documentation.

| Deployment step | Requirement |
| --- | --- |
| Database setup | Use an isolated PostgreSQL database or Neon branch. Run migrations and role provisioning in a trusted environment with `DATABASE_URL` and `APP_DATABASE_URL`; seed only if demo data is wanted |
| Staff setup | Provision each approved Clerk user and configure Clerk for the deployed domain |
| Application runtime | Use `npm run build`. Set `APP_DATABASE_URL`, Clerk keys and sign-in URL, rate-limit policy, trusted IP header, and server-only hash secret |
| Secret boundary | Keep `DATABASE_URL`, seed credentials, and the hash secret out of browser variables; never put the administrator URL in the running app |
| Database capability | The provider must support role creation, explicit grants, and the provisioning script's `SECURITY DEFINER` function |
| Final check | Test public submission and approved and denied staff access on the deployed domain |

## Demo

**3–5 minute walkthrough: [LINK TO BE ADDED].** Suggested path: public form → saved request ID → staff sign-in → queue and detail → provider assignment → status change → activity timeline; point out where validation and staff authorization run.

## Known limitations

- There is no PostgreSQL RLS or bot challenge. The application server remains the staff-authorization boundary. A shared global rate-limit bucket is restrictive until a trusted ingress IP header is configured.
- Duplicate matching uses the normalized phones stored by the application; legacy rows with other phone formats will not match. The warning lists at most 20 related requests, while its count includes all matches. Provider language is a single explicit capability, and the ranking is advisory. Calendar view is not implemented.
- CSV streaming keeps memory bounded by 200-row batches. If a database failure occurs after the download starts, the client may receive an incomplete file; retry the export.
- Staff approval is an administrator CLI workflow, not a self-service console feature. Production monitoring and automated provisioning/deployment are not included.
