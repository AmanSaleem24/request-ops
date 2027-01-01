import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { postgresStream } from "../lib/pg-stream.ts";
import { duplicateWhere } from "../lib/recent-duplicates.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";

test("Neon runtime role atomically counts concurrent rate attempts and can read status groups", {
  skip: process.env.RUN_DB_INTEGRATION !== "1",
}, async () => {
  const { config } = await import("dotenv");
  config({ path: ".env.admin", quiet: true });
  config({ path: ".env", quiet: true });
  const appUrl = process.env.APP_DATABASE_URL!;
  const adminUrl = process.env.DATABASE_URL!;
  const runtime = new pg.Pool({ connectionString: appUrl, stream: postgresStream(appUrl), max: 8 });
  const admin = new pg.Client({ connectionString: adminUrl, stream: postgresStream(adminUrl) });
  const key = `integration-${randomUUID()}`;
  let connected = false;
  try {
    await admin.connect();
    connected = true;
    const increments = await Promise.all(Array.from({ length: 8 }, () => runtime.query<{ count: number; retryAfter: number }>(
      `INSERT INTO "RateLimitBucket" ("key", "window", "count")
       VALUES ($1, floor(extract(epoch from now()) / $2)::bigint, 1)
       ON CONFLICT ("key", "window") DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
       RETURNING "count", (("window" + 1) * $2 - extract(epoch from now()))::double precision AS "retryAfter"`,
      [key, 600],
    )));
    assert.deepEqual(increments.map((result) => result.rows[0].count).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.ok(increments.every((result) => result.rows[0].retryAfter > 0 && result.rows[0].retryAfter <= 600));
    const groups = await runtime.query('SELECT status, count(*)::integer AS count FROM "Request" GROUP BY status');
    assert.ok(Array.isArray(groups.rows));
    const index = await runtime.query("SELECT indexname FROM pg_indexes WHERE tablename = 'Request' AND indexname = 'Request_phone_serviceType_createdAt_idx'");
    assert.equal(index.rowCount, 1);
    await assert.rejects(runtime.query('DELETE FROM "Request" WHERE false'));
  } finally {
    if (connected) await admin.query('DELETE FROM "RateLimitBucket" WHERE "key" = $1', [key]);
    await runtime.end();
    await admin.end();
  }
});

test("restricted Neon duplicate lookup finds only matching recent peers", {
  skip: process.env.RUN_DB_INTEGRATION !== "1",
}, async () => {
  const { config } = await import("dotenv");
  config({ path: ".env.admin", quiet: true });
  config({ path: ".env", quiet: true });
  const adminUrl = process.env.DATABASE_URL!;
  const appUrl = process.env.APP_DATABASE_URL!;
  const admin = new pg.Client({ connectionString: adminUrl, stream: postgresStream(adminUrl) });
  const app = new PrismaClient({ adapter: new PrismaPg({ connectionString: appUrl, stream: postgresStream(appUrl) }) });
  const ids: string[] = Array.from({ length: 6 }, () => randomUUID());
  const phone = `9${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, "0")}`;
  const otherPhone = phone[0] + (phone[1] === "8" ? "7" : "8") + phone.slice(2);
  const at = new Date("2027-01-01T12:00:00Z");
  let connected = false;
  try {
    await admin.connect();
    connected = true;
    const cases = [
      [ids[0], phone, "PLUMBING", at],
      [ids[1], phone, "PLUMBING", new Date(at.getTime() - 60_000)],
      [ids[2], phone, "PLUMBING", new Date(at.getTime() + 60_000)],
      [ids[3], otherPhone, "PLUMBING", at],
      [ids[4], phone, "CLEANING", at],
      [ids[5], phone, "PLUMBING", new Date(at.getTime() - 25 * 60 * 60 * 1000)],
    ] as const;
    for (const [id, phone, service, createdAt] of cases) {
      await admin.query(`INSERT INTO "Request" ("id", "name", "phone", "serviceType", "city", "area", "preferredDate", "language", "status", "createdAt", "updatedAt")
        VALUES ($1, 'Duplicate test', $2, $3::"ServiceType", 'Mumbai', 'Andheri', '2027-01-02', 'HINDI', 'NEW', $4::timestamp, $4::timestamp)`, [id, phone, service, createdAt.toISOString().slice(0, -1)]);
    }
    const where = duplicateWhere({ id: ids[0], phone, serviceType: "PLUMBING", createdAt: at }, 24);
    const matches = await app.request.findMany({ where, select: { id: true }, orderBy: { id: "asc" } });
    assert.deepEqual(matches.map((row) => ids.indexOf(row.id)).sort(), [1, 2]);
    assert.equal(await app.request.count({ where }), 2);
  } finally {
    if (connected) await admin.query('DELETE FROM "Request" WHERE "id" = ANY($1::uuid[])', [ids]);
    await app.$disconnect();
    await admin.end();
  }
});
