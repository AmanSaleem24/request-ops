This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Database seed

Use Node.js 24 or newer for the TypeScript seed script. Set these values in `.env`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/mydb
SEED_STAFF_EMAIL=ops@example.com
SEED_STAFF_PASSWORD=choose-a-password-with-at-least-12-characters
```

Apply the migration, then seed the database:

```bash
npm ci
npx prisma migrate deploy
npx prisma db seed
```

The seed creates one staff account, four providers, and three sample requests with initial status events. Running it again does not duplicate or overwrite existing records. The staff password is hashed with scrypt and is set only when the account is first created; changing the seed environment variable later does not reset it.

## Staff authentication and approval

Clerk authenticates the browser session. The server then looks up Clerk's verified user ID in the `Staff` table and requires `isActive = true`. The public request form and `POST /api/requests` do not require a session. Prisma and `DATABASE_URL` stay on the server; no browser code can create or approve staff.

Set these Clerk variables in `.env.local` (keep `DATABASE_URL` in `.env` for Prisma CLI commands):

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_your_key
CLERK_SECRET_KEY=sk_your_key
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/staff/sign-in
```

Apply the new migration with `npx prisma migrate deploy`. To approve the first staff member:

1. Have a `Staff` row with the person's email in lowercase. The existing seed can create this row. Its `passwordHash` field belongs to the earlier local-login setup and is not used by Clerk.
2. Create the matching Clerk user and verify their primary email address. Copy their Clerk user ID from the Clerk Dashboard.
3. Run `CLERK_USER_ID=user_xxx npm run staff:provision` locally. This command uses the Clerk secret key to verify the user, matches the verified email to an existing active Staff row, and links the user ID. It does not create Staff rows or approve accounts through a public route.

The `clerkUserId` column is nullable so existing seeded rows remain valid; an unlinked row grants no console access. The column is unique so one Clerk user ID cannot be linked to multiple staff rows. Disable Clerk sign-up in the Clerk Dashboard if the application should not offer ordinary account creation.

For a manual check, visit `/staff` while signed out, then `/api/staff/me`. The page should redirect to `/staff/sign-in`; the API should return JSON `401`. Sign in with an unlinked Clerk user to see the access-denied page and JSON `403`. After provisioning, `/staff` should show the approved identity and the API should return only the internal staff ID and email. Setting `Staff.isActive` to `false` must deny access again. Confirm `/request` still works while signed out.

Database row-level security has not been configured. Current staff reads are checked in server code, and every future staff API, server action, and page that accesses protected data must call `requireStaff()` or an equivalent server-side guard. Complete and verify the project's overall RLS or equivalent access-control design before submitting the take-home.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
