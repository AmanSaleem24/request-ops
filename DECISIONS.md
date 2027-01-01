# ServOps engineering decisions

This document records the reasoning behind the implemented take-home scope. Setup commands and feature inventory are in [README.md](README.md).

## Project approach

I designed the architecture around one public write path and one staff-only operations path, then developed the core in increments: relational schema and seed data, public intake, Clerk-backed staff access and listing, request detail and mutations, database permissions and concurrency tests, then UI refinement. The Git history follows those stages. This kept each workflow reviewable while the authorization and audit rules became more specific.

The assignment prioritizes a working core over optional breadth. The implementation covers submission, staff review, assignment, the four-state workflow, and audit visibility. Optional reporting and export features were left for later work.

## Technology choices

Next.js App Router places public pages, protected pages, and API handlers in one TypeScript repository. Server components perform authorized initial reads; client components handle form state and operational controls. This avoids a separate frontend/API deployment for the assignment, while still keeping mutations behind server endpoints. TypeScript catches interface drift between these layers.

I chose PostgreSQL for relationships, constraints, transactions, and row locks. Prisma provides migrations and typed queries, with raw SQL where its schema or query API does not express the needed `CHECK` constraints and locks. Clerk owns sign-in and session verification; ServOps owns the separate staff-approval decision. React Hook Form and Zod provide field feedback and a shared validation contract between browser and server. CSS Modules and Tailwind CSS support the responsive UI without introducing a component-library dependency.

A custom authentication system or a separate API service would add credential/session and deployment work without improving the assignment's central request workflow. PostgreSQL RLS would offer another access boundary, but this implementation instead uses server-side staff checks and a restricted runtime role, with the limitations described below. The production build explicitly uses `next build --webpack`: the default Turbopack build failed in the development environment during CSS processing, while the webpack build completed. This is a tooling choice, not a product feature.

## Database design

`Request` stores the customer's details and current status. `Provider` stores service coverage and active state. `Staff` is the local authorization record linked to an optional unique Clerk user ID. `Assignment` links a request, provider, and assigning staff member; `StatusEvent` links a request and, when applicable, the staff member who changed its status. The initial public creation event has no actor. Foreign keys use restricted deletion, so referenced requests, providers, and staff cannot be silently removed with their history.

UUID primary keys avoid exposing sequential identifiers. Enums constrain service, language, and status values. Indexes support request status/newest ordering, service and location filters, phone lookup, and per-request audit retrieval. The SQL migrations add `CHECK` constraints rejecting blank required Request/Provider text and a status event whose before/after values are equal; Prisma's schema does not model those checks. Application validation is still needed for useful field errors and rules such as a future preferred date.

Assignment history is append-only. The current provider is derived from the latest `assignedAt`, then `id`, rather than overwriting a provider column on Request. Status changes have their own append-only event table because status and provider selection are different actions with different facts to audit. This duplicates the current status in `Request`, but makes the staff list efficient; the transaction keeps that value and its event consistent. The schema does not itself enforce the complete workflow or prevent an administrator from editing history directly.

The seed uses stable IDs and upserts four providers, three requests with initial events, and one Staff row. `Staff.passwordHash` is a legacy seed field; Clerk, not that hash, authenticates users.

## Authentication and authorization

Clerk verifies the browser session. `requireStaff()` takes the verified Clerk user ID, looks up the matching Staff row, and requires `isActive`. A valid Clerk account without that row remains unapproved. The proxy redirects anonymous page visits early, while the console layout, server reads, and staff API handlers perform their own checks; the proxy is not the authorization boundary. Protected APIs use `401` for no session and `403` for an unapproved or inactive account.

Staff provisioning is deliberate. A trusted administrator creates or identifies an active Staff row. `npm run staff:provision`, given `CLERK_USER_ID`, checks the Clerk user's verified primary email, matches it to that row, and refuses inactive or conflicting links. The seed's password hash cannot be used to enter the console. Ordinary Clerk sign-up does not grant Staff membership.

Administrative `DATABASE_URL` is used by migrations, seed, and provisioning scripts. The app uses only `APP_DATABASE_URL`; absence of that variable fails startup. `db:provision-runtime` creates or rotates a separate login, removes broad `PUBLIC` grants, and grants only the operations the app needs. The runtime login can read Request, Provider, Assignment, and StatusEvent, plus selected Staff identity/active columns; it can insert Request and append Assignment/StatusEvent, and update only Request status and update time. It cannot write Staff or Provider, delete Request, edit/delete audit rows, or read `Staff.passwordHash`. The role script must run against a dedicated database with sufficient administrator privileges, and grants need review after schema changes.

PostgreSQL RLS is **not enabled**. The server's `requireStaff()` checks and the restricted role are the implemented access control. This means a compromised application server or runtime credential can still read customer records and insert forged audit rows: PostgreSQL cannot identify the individual Clerk user behind a shared runtime credential. There is no database policy enforcing staff membership or the whole status state machine. Network restrictions, secret handling, and careful review of every new protected endpoint therefore remain necessary.

## Status transition design

The state machine is explicit: `NEW → CONTACTED → MATCHED → CLOSED`, with only the immediate next step accepted. The API rejects repeated, backward, skipped, or post-closure transitions. `MATCHED` requires an existing provider assignment. `CLOSED` is terminal and prevents further assignments; there is no reopen or undo workflow.

The server applies these rules after locking the Request row. It updates `Request.status` and inserts the actor-linked `StatusEvent` in one Prisma interactive transaction. If the event insert fails, the status update rolls back. The public submission similarly creates Request and its initial `NEW` event together. The UI shows only the next action and asks for confirmation before closure, but the API enforces the same rule independently of the UI.

## Provider assignment design

A provider must exist, be active, and offer the request's service. Assignments are permitted while the request is `NEW`, `CONTACTED`, or `MATCHED`, including a later reassignment. City and area matches appear first in the picker; they are preferences rather than eligibility requirements. Language is shown to staff but is not part of ranking.

The API rejects assigning the provider already current for the request. Returning to an earlier provider after an intervening assignment is allowed and creates a new row. Append-only rows preserve who selected whom and when. Assignment does not advance Request status: selecting a provider and confirming that a request is matched are distinct operational judgments. A separate status action records the latter.

## Concurrency and race conditions

Both assignment and status transactions acquire `SELECT ... FOR UPDATE` on the same Request row before reading their business preconditions. This serializes competing mutations for one request. After the lock is acquired, assignment rechecks whether the request is closed, locks the selected provider, then rechecks its active state and service type before reading the latest assignment and inserting a new one. The status path reads the locked status, verifies the immediate transition and any assignment needed for `MATCHED`, then updates status and inserts its event.

The runtime role cannot directly `SELECT ... FOR SHARE` on Provider without PostgreSQL UPDATE privilege, which would allow unwanted Provider edits. The role-provisioning script installs an administrator-owned `SECURITY DEFINER` function with a fixed search path, schema-qualified Provider reference, UUID input, and narrowly granted EXECUTE. It takes `FOR SHARE` and returns only the eligibility fields. Ordinary Provider updates conflict with that lock until the assignment transaction ends.

If closure obtains the Request lock first, a later assignment waits and then observes `CLOSED`; if assignment wins first, it completes before closure. Two status changes or two assignments similarly re-evaluate against the committed winner. A transaction failure rolls back its Request change and audit insert together. Tests exercise duplicate selection, rollback, row-lock serialization, and concurrent status attempts against PostgreSQL.

Audit timestamps are chosen from the database clock after the Request lock and made later than existing status/assignment timestamps for that request. This preserves the order of successful local mutations even within one millisecond. Historical rows can still share a timestamp, so the timeline uses kind and ID as stable tie-breakers. These guarantees apply to these service paths and ordinary conflicting row updates; direct privileged writers can bypass application rules, and future mutation paths must take the same locks in the same order.

## Validation and security decisions

The public form and API share a strict Zod schema. It normalizes Indian mobile numbers, checks enum values and required text, limits notes, and rejects past preferred dates using the India calendar day. The browser gives immediate feedback, while the API revalidates because browser checks can be bypassed. Staff list filters, IDs, assignment bodies, and status bodies are validated separately; strict objects reject extra fields, including attempted client-supplied status or staff identity.

Staff assignment and status mutations require a same-origin `Origin` or `Referer`, JSON content type, and at most 1 KiB of actual body bytes. Anonymous public submission accepts JSON up to 16 KiB. Source-header checks reduce browser cross-site mutation risk but are not authentication for a non-browser client. The reverse proxy must preserve the external origin and source headers. Protected responses are private and non-cacheable; expected conflicts return specific 4xx codes, while unexpected database errors return generic messages without exposing raw records or credentials.

## UI/UX decisions

The public path keeps intake short and shows validation near each field, a disabled/loading submit state, a save error, and the resulting request ID. The authenticated workspace favors scanning: filters and pagination in the queue, then a detail page that places current provider and next status action beside the complete activity record. The Manage request panel keeps one next action visible; reassignment stays available without competing with status progression. The timeline retains every event and full timestamp, with less-used actor and provider details expandable.

Initial data is rendered server-side after authorization, while interactive controls refresh from protected APIs. Conflict responses trigger a refresh so a stale page does not silently overwrite another staff member's work. Loading skeletons, empty messages, error boundaries, and mobile layouts cover the common operational states. Visual styling does not replace semantic labels, focus states, or server checks.

## Trade-offs and limitations

- The application server is the staff-authorization boundary; there is no PostgreSQL RLS or per-user database identity. The runtime role limits damage but cannot distinguish individual staff users.
- The public endpoint has validation and a byte cap, but no rate limiter, bot guard, or duplicate-request warning. It may need traffic controls before higher-volume use.
- Area/city ordering is implemented, but language-aware provider ranking, a status-count dashboard, CSV export, and a calendar view are not. These were optional assignment goals.
- Staff approval requires a trusted CLI and existing active Staff row. There is no in-product staff administration, monitoring dashboard, or automated database setup on deploy.
- The `--webpack` production build flag addresses a development-environment Turbopack failure. PostgreSQL fixture tests need a migrated, isolated test database with administrator and restricted-role URLs; remote database latency can make them slower than unit tests.

## AI-assisted development

I designed the architecture and directed the project. I used OpenAI Codex to create design concepts, then selected and amended the designs. Codex implemented the application and assisted with refactoring, debugging, tests, UI iteration, and documentation while I tracked progress and made decisions. This was AI-assisted work; I did not write every line myself.

The repository and tests show the resulting implementation and checks. They do not independently establish my time spent, a line-by-line personal review, or the production environment configuration. I still need to add the walkthrough recording and confirm any further production checks I report.

## Time spent

**Total development time: 8 hours.**

## What I would improve next

First, add rate limiting and abuse monitoring to the public endpoint. Next, automate migration/role provisioning and deployment checks without placing the administrator URL in the running app. After that, add operational visibility such as request counts, duplicate warnings, and export only where staff workflows demonstrate a need. Additional tests could cover deployed Clerk configuration and end-to-end staff access, which the repository's unit and PostgreSQL tests cannot verify on their own.
