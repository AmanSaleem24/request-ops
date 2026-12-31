# ServOps

ServOps accepts public service requests and provides an approved staff console for triage, provider assignment, and status progression. It uses Next.js 16, Clerk, Prisma 7, and PostgreSQL.

## Local setup

Use Node.js 24 or newer and a **dedicated development PostgreSQL database**. Copy `.env.example` to `.env`, `.env.admin.example` to `.env.admin`, and `.env.local.example` to `.env.local`. Replace every placeholder. `DATABASE_URL` in `.env.admin` must be a database owner or administrator URL used only for migrations, seed, staff provisioning, and role provisioning. `APP_DATABASE_URL` in `.env` must target the same database with a distinct, long random password and restricted role name. The publishable Clerk key alone uses the `NEXT_PUBLIC_` prefix. Never place `DATABASE_URL` in `.env` or `.env.local`, because Next.js loads those into the app process.

```bash
npm ci
npx prisma migrate deploy
npm run db:provision-runtime
npx prisma db seed
npm run dev
```

The role provisioning command needs `CREATEROLE` and grant/revoke rights. It creates or rotates the runtime login, grants the permissions described below, and installs a fixed provider-lock function. Run it again after schema migrations change tables or columns. The two URLs must use the same host and database path during provisioning. If production uses a separate pooler host, provision with its direct database endpoint first, then configure the runtime pooler URL for that same role and database. The script assumes an isolated ServOps database; it revokes `PUBLIC` table rights and `CREATE` on schema `public`. Do not point it at a shared database. Never put the administrator URL in application runtime environment variables in production. Set `APP_DATABASE_URL` and Clerk keys on the app server, and run migrations/provisioning in a separate privileged deployment step.

The seed creates a staff row, providers, sample requests, and initial audit events without overwriting existing rows. `SEED_STAFF_EMAIL` and `SEED_STAFF_PASSWORD` are required by the legacy seed; its password hash is **not** used for Clerk sign-in. To approve a person, create and verify their Clerk user, create or identify an **active** Staff row with that verified primary email, then run `CLERK_USER_ID=user_xxx npm run staff:provision` with the privileged `DATABASE_URL` and Clerk secret. The script refuses inactive rows and conflicting account mappings. Ordinary Clerk sign-up grants no staff permission. Disable sign-up in Clerk if ordinary account creation is unwanted.

For production, create a dedicated database and administrator credential through your hosting provider. Supply `DATABASE_URL` and seed settings from `.env.admin.example`, plus `APP_DATABASE_URL`, to a privileged setup job; run the four setup commands above through `npx prisma db seed`. Deploy the app with only `APP_DATABASE_URL` and Clerk keys. Build artifacts can be produced in the privileged job; the running app must not receive `DATABASE_URL`. The provider must support role creation, `GRANT`/`REVOKE`, and a `SECURITY DEFINER` SQL function. If it does not, this deployment model needs adaptation and retesting before release. Restrict network access to PostgreSQL and use TLS according to the provider's requirements.

## Access control

Clerk proves the server session identity. `requireStaff()` looks up that verified Clerk ID in `Staff` and checks `isActive`. Protected pages and API handlers perform this check before customer queries or writes; the proxy is only an early redirect for pages. Protected APIs return JSON `401` (no session) or `403` (no active approved Staff row) with `Cache-Control: private, no-store`. Protected Prisma access uses `APP_DATABASE_URL`; it never reaches browser code. No client-facing endpoint creates, edits, or deletes Staff or audit rows.

| Actor | Public form/submission | Staff requests, providers, audit | Assign / transition | Provision staff |
| --- | --- | --- | --- | --- |
| Anonymous | Yes | No | No | No |
| Signed in but unapproved | Yes | No | No | No |
| Inactive Staff | Yes | No | No | No |
| Active approved Staff | Yes | Yes | Subject to business rules | No |
| Administrator | Through trusted server tools | According to their Staff membership | According to their Staff membership | Trusted CLI process |

**This project does not enable PostgreSQL RLS.** The equivalent access-control boundary is server-side Clerk/Staff authorization plus a least-privilege runtime database role. The role can read the operational tables, insert Requests and append audit rows, and update only `Request.status`/`updatedAt`. It cannot write Staff or Provider, delete Requests, update/delete Assignment or StatusEvent, or read `Staff.passwordHash`. PostgreSQL requires UPDATE permission for `SELECT ... FOR SHARE`; the app therefore calls a narrowly scoped administrator-owned function that locks and returns only provider eligibility columns. Both mutation paths lock the Request row and write status/audit data atomically. Audit timestamps and actors are set on the server; the public API always creates `NEW` plus an initial event.

This design trusts the application server: a stolen runtime database credential could read customer rows and insert forged audit rows, since PostgreSQL cannot know a Clerk identity from that credential. No database policy enforces individual staff membership or the full status state machine. Restrict and rotate the runtime credential, protect the application host, and keep database backups and administrative access separate. A new protected endpoint must call `requireStaff()` before its data operation.

Staff POST/PATCH endpoints require a same-origin `Origin` or `Referer`, JSON content type, strict body validation, and a 1 KiB byte limit. The public submission remains anonymous and has a 16 KiB limit. Do not strip those source headers at a reverse proxy; preserve the external request origin. These checks reduce browser CSRF risk but are not authentication for non-browser clients.

## Verification

```bash
npm test
RUN_DB_INTEGRATION=1 npm test
npx prisma validate
npx tsc --noEmit
npm run lint
git diff --check
npm run build
```

Database tests require a migrated, dedicated test database with both URLs and the provisioned runtime role. They verify actual role permissions, rollback, and concurrent assignment/status operations. Never run fixture tests against production. For manual checks, submit a request while signed out; direct GETs under `/api/staff` must return `401`. A signed-in unapproved or inactive user must get `403`. An approved user can view the list/detail, assign an active matching provider, then move `NEW → CONTACTED → MATCHED → CLOSED`; matching requires an assignment, and CLOSED denies another assignment. Cross-origin mutations and unexpected body fields must fail. Check the unified timeline after each action and confirm failed actions add no audit row.

See [DECISIONS.md](DECISIONS.md) for the transaction and security decisions.

## Submission deliverables

- Repository URL: https://github.com/AmanSaleem24/request-ops (configured `origin`; public access and whether local changes have been pushed were not verified). This repository contains migrations, seed data, tests, README, and DECISIONS.
- Live deployment URL: **pending**. Deployment was not performed in this verification; use the production setup above. If deployment fails, record the provider-specific reason and retain the local run steps.
- Walkthrough recording URL: **pending**. Record 3–5 minutes showing public form, saved request ID, login, console, provider assignment, status change, and visible audit entry. Point out client/server validation and `requireStaff()`.
- Actual time spent: **pending from project owner**; see DECISIONS.md. Optional stretch goals have not been implemented.
