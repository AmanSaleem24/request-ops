import { config } from "dotenv";
import pg from "pg";
import { postgresStream } from "../lib/pg-stream.ts";

config({ path: ".env.admin", quiet: true });
config({ path: ".env", quiet: true });

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function quotedIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function quotedLiteral(value: string): string {
  if (value.includes("\0")) throw new Error("Invalid database password");
  return `'${value.replaceAll("'", "''")}'`;
}

const adminUrl = new URL(required("DATABASE_URL"));
const runtimeUrl = new URL(required("APP_DATABASE_URL"));
const roleName = decodeURIComponent(runtimeUrl.username);
const password = decodeURIComponent(runtimeUrl.password);

if (!/^[a-z][a-z0-9_]{2,62}$/.test(roleName) || roleName === "postgres" || !password) {
  throw new Error("APP_DATABASE_URL must use a dedicated lowercase role with a password");
}
if (adminUrl.host !== runtimeUrl.host || adminUrl.pathname !== runtimeUrl.pathname) {
  throw new Error("DATABASE_URL and APP_DATABASE_URL must target the same database");
}
if (adminUrl.username === runtimeUrl.username) {
  throw new Error("The runtime role must differ from the database administrator");
}

const role = quotedIdentifier(roleName);
const database = quotedIdentifier(decodeURIComponent(adminUrl.pathname.slice(1)));
const client = new pg.Client({
  connectionString: adminUrl.toString(),
  stream: postgresStream(adminUrl.toString()),
});

async function main() {
  await client.connect();
  await client.query("BEGIN");
  try {
    const existing = await client.query<{
      oid: number; rolsuper: boolean; rolcreatedb: boolean; rolcreaterole: boolean;
      rolreplication: boolean; rolbypassrls: boolean;
    }>(`SELECT oid, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls
        FROM pg_roles WHERE rolname = $1`, [roleName]);
    if (existing.rows.length) {
      const row = existing.rows[0];
      if (row.rolsuper || row.rolcreatedb || row.rolcreaterole || row.rolreplication || row.rolbypassrls) {
        throw new Error("Existing runtime role has elevated attributes");
      }
      const membership = await client.query("SELECT 1 FROM pg_auth_members WHERE member = $1 LIMIT 1", [row.oid]);
      if (membership.rowCount) throw new Error("Existing runtime role belongs to another role");
      const ownership = await client.query(
        `SELECT 1 FROM pg_class WHERE relowner = $1
         UNION ALL SELECT 1 FROM pg_namespace WHERE nspowner = $1
         UNION ALL SELECT 1 FROM pg_proc WHERE proowner = $1
         UNION ALL SELECT 1 FROM pg_database WHERE datdba = $1 LIMIT 1`, [row.oid],
      );
      if (ownership.rowCount) throw new Error("Existing runtime role owns database objects");
      await client.query("SAVEPOINT rotate_existing_role");
      try {
        await client.query(`ALTER ROLE ${role} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${quotedLiteral(password)}`);
        await client.query("RELEASE SAVEPOINT rotate_existing_role");
      } catch (error) {
        await client.query("ROLLBACK TO SAVEPOINT rotate_existing_role");
        await client.query("RELEASE SAVEPOINT rotate_existing_role");
        if (!(error && typeof error === "object" && "code" in error && error.code === "42501")) throw error;
        // Some managed database owners can grant on their tables but cannot alter
        // a pre-existing login. Its attributes were checked above; verify its
        // configured password through the runtime connection after provisioning.
        console.warn("Database owner cannot rotate the existing runtime role; retaining its current password.");
      }
    } else {
      await client.query(`CREATE ROLE ${role} LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${quotedLiteral(password)}`);
    }

    // This application expects a dedicated database, so PUBLIC grants cannot
    // accidentally give the runtime role broader access to its tables.
    await client.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
    await client.query('REVOKE ALL ON TABLE "Request", "Provider", "Staff", "Assignment", "StatusEvent", "RateLimitBucket" FROM PUBLIC');
    await client.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${role}`);
    // Table-level REVOKE does not clear historical column-level grants.
    for (const table of ["Request", "Provider", "Staff", "Assignment", "StatusEvent", "RateLimitBucket"]) {
      const columns = await client.query<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`, [table],
      );
      const list = columns.rows.map(({ column_name }) => quotedIdentifier(column_name)).join(", ");
      if (list) await client.query(`REVOKE ALL (${list}) ON TABLE ${quotedIdentifier(table)} FROM ${role}`);
    }
    await client.query(`REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${role}`);
    await client.query(`REVOKE ALL ON SCHEMA public FROM ${role}`);
    await client.query(`GRANT CONNECT ON DATABASE ${database} TO ${role}`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    await client.query(`GRANT USAGE ON TYPE "RequestStatus", "ServiceType", "Language" TO ${role}`);
    await client.query(`GRANT SELECT ON "Request", "Provider", "Assignment", "StatusEvent" TO ${role}`);
    await client.query(`GRANT SELECT ("id", "email", "clerkUserId", "isActive") ON "Staff" TO ${role}`);
    await client.query(`GRANT INSERT ON "Request" TO ${role}`);
    await client.query(`GRANT UPDATE ("status", "updatedAt") ON "Request" TO ${role}`);
    await client.query(`GRANT INSERT ("id", "requestId", "providerId", "assignedById", "assignedAt") ON "Assignment" TO ${role}`);
    await client.query(`GRANT INSERT ("id", "requestId", "fromStatus", "toStatus", "changedById", "createdAt") ON "StatusEvent" TO ${role}`);
    await client.query(`GRANT SELECT, INSERT, UPDATE ON "RateLimitBucket" TO ${role}`);
    // FOR SHARE needs UPDATE privilege in PostgreSQL. This fixed, definer-owned
    // function takes the same row lock without granting Provider UPDATE to the app.
    await client.query(`CREATE OR REPLACE FUNCTION public.servops_lock_provider_for_assignment(provider_id uuid)
      RETURNS TABLE ("isActive" boolean, "serviceType" text)
      LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
        SELECT p."isActive", p."serviceType"::text
        FROM public."Provider" AS p WHERE p."id" = provider_id FOR SHARE
      $$`);
    const functionOwner = await client.query<{ owned: boolean }>(
      `SELECT p.proowner = (SELECT oid FROM pg_roles WHERE rolname = current_user) AS owned
       FROM pg_proc p WHERE p.oid = 'public.servops_lock_provider_for_assignment(uuid)'::regprocedure`,
    );
    if (!functionOwner.rows[0]?.owned) throw new Error("Provider lock function must be owned by the administrator");
    await client.query("REVOKE ALL ON FUNCTION public.servops_lock_provider_for_assignment(uuid) FROM PUBLIC");
    await client.query(`GRANT EXECUTE ON FUNCTION public.servops_lock_provider_for_assignment(uuid) TO ${role}`);
    await client.query("COMMIT");
    console.log(`Provisioned restricted database role ${roleName}.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

main()
  .catch((error: unknown) => {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "unknown";
    const detail = error instanceof Error ? error.message.replaceAll(password, "[redacted]") : "unknown database error";
    console.error(`Database role provisioning failed (${code}): ${detail}`);
    process.exitCode = 1;
  })
  .finally(async () => { await client.end(); });
