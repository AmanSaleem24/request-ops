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

- Staff can assign an active provider whose service matches the request while its status is `NEW`, `CONTACTED`, or `MATCHED`. Area and city matches are shown first; location is a preference, not an eligibility rule.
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

Migrations create the tables and constraints. Role provisioning revokes broad `PUBLIC` table access, grants only required runtime permissions, and installs the provider-lock function. Run it again after migrations that alter database objects. The seed adds one Staff row, four providers, three sample requests, and initial status events without overwriting existing seed rows.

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

For PostgreSQL integration tests, migrate a **dedicated test database** and provision its restricted runtime role first. Configure `.env.admin` and `.env` for that same test database. The integration suite exercises real role permissions, rollback, assignment/status history, and competing writes; it creates and removes fixture rows. Never point it at production. A manual end-to-end check should cover public submission, staff approval denial, provider assignment, each status step, and visible audit entries.

## Security

Clerk verifies the session; `requireStaff()` resolves its user ID to an active Staff row before protected data access. `proxy.ts` redirects unauthenticated page visits early, but protected pages and API handlers perform their own authorization. APIs return private, non-cacheable staff responses and do not return raw database errors to clients.

The runtime role can read operational tables and only selected Staff columns, insert Requests and audit rows, and update only `Request.status`/`updatedAt`. It cannot edit Staff or Provider, delete Requests, or update/delete audit history. A narrow administrator-owned function takes a provider row lock without granting Provider UPDATE. Input schemas reject extra fields, mutation endpoints check origin/referer, and byte limits are enforced while reading request bodies. Transactions keep the request and its audit records together.

This is **server-side authorization plus least-privilege database access, not PostgreSQL RLS**. One runtime credential serves the application: a compromised server or runtime credential could read customer data and insert forged audit records. The database does not independently verify a Clerk user or enforce the complete state machine. See [DECISIONS.md](DECISIONS.md#authentication-and-authorization) for the trust boundary.

## Deployment

The live homepage is reachable at [https://request-ops-flame.vercel.app/](https://request-ops-flame.vercel.app/). The deployed environment variables and a production staff workflow have not been verified for this documentation.

For a production deployment, use an isolated PostgreSQL database or Neon branch. In a trusted setup environment, run migrations and role provisioning with `DATABASE_URL` and `APP_DATABASE_URL`; seed only if demo data is desired, then provision each approved Clerk user. Import the repository into Vercel as a Next.js project, use the repository build command (`npm run build`), and set only `APP_DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/staff/sign-in` for the running app. Do **not** put `DATABASE_URL` or seed credentials into Vercel runtime variables. Configure Clerk for the deployed domain and test public submission plus approved and denied staff access after deployment. The database provider must support role creation, explicit grants, and the `SECURITY DEFINER` function used by provisioning.

## Demo

**3–5 minute walkthrough: [LINK TO BE ADDED].** Suggested path: public form → saved request ID → staff sign-in → queue and detail → provider assignment → status change → activity timeline; point out where validation and staff authorization run.

## Known limitations

- There is no PostgreSQL RLS or public submission rate limiter/bot guard. The application server remains the staff-authorization boundary.
- Provider choices are prioritized by area/city, but language is displayed rather than used for ranking. Duplicate-request warnings, a status-count dashboard, CSV export, and calendar view are not implemented.
- Staff approval is an administrator CLI workflow, not a self-service console feature. Production monitoring and automated provisioning/deployment are not included.
