import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.ts";
import { assignProviderInTransaction } from "../lib/assign-provider.ts";
import { createPublicRequest } from "../lib/create-public-request.ts";
import { postgresStream } from "../lib/pg-stream.ts";
import { requestDetailSelect } from "../lib/staff-request-detail.ts";
import { staffRequestWhere } from "../lib/staff-request-query.ts";
import { transitionRequestStatusInTransaction } from "../lib/transition-request-status.ts";

test("restricted PostgreSQL runtime role permits workflows but denies privileged writes", {
  skip: process.env.RUN_DB_INTEGRATION !== "1",
}, async () => {
  const { config } = await import("dotenv");
  config({ path: ".env.admin", quiet: true });
  config({ path: ".env", quiet: true });
  const adminUrl = process.env.DATABASE_URL;
  const appUrl = process.env.APP_DATABASE_URL;
  assert.ok(adminUrl && appUrl && adminUrl !== appUrl, "separate database URLs are required");
  const transactionOptions = { maxWait: 30_000, timeout: 20_000 };
  const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, stream: postgresStream(adminUrl) }), transactionOptions });
  const app = new PrismaClient({ adapter: new PrismaPg({ connectionString: appUrl, stream: postgresStream(appUrl) }), transactionOptions });
  const staffId = randomUUID();
  const providerId = randomUUID();
  let requestId: string | null = null;

  try {
    const [role] = await app.$queryRaw<Array<{ name: string; superuser: boolean; bypassrls: boolean }>>`
      SELECT current_user AS name, r.rolsuper AS superuser, r.rolbypassrls AS bypassrls
      FROM pg_roles r WHERE r.rolname = current_user
    `;
    assert.equal(role.name, decodeURIComponent(new URL(appUrl).username));
    assert.equal(role.superuser, false);
    assert.equal(role.bypassrls, false);

    await admin.staff.create({ data: {
      id: staffId, email: `security-test-${staffId}@example.invalid`,
      clerkUserId: `user_${staffId}`, passwordHash: "test-only", isActive: true,
    } });
    await admin.provider.create({ data: {
      id: providerId, name: "Security test provider", phone: "9000000000",
      serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", language: "HINDI",
    } });
    await assert.rejects(admin.provider.create({ data: {
      name: "   ", phone: "9000000000", serviceType: "PLUMBING",
      city: "Mumbai", area: "Andheri", language: "HINDI",
    } }));
    assert.deepEqual(await app.staff.findUnique({
      where: { clerkUserId: `user_${staffId}` },
      select: { id: true, email: true, isActive: true },
    }), { id: staffId, email: `security-test-${staffId}@example.invalid`, isActive: true });
    await assert.rejects(app.$queryRaw`SELECT "passwordHash" FROM "Staff" LIMIT 1`);

    requestId = await createPublicRequest({
      name: "Security test", phone: "9000000000", serviceType: "PLUMBING",
      city: "Mumbai", area: "Andheri", preferredDate: "2027-01-01",
      language: "HINDI", notes: "",
    }, app);
    const created = await app.request.findUniqueOrThrow({ where: { id: requestId }, select: requestDetailSelect });
    assert.equal(created.status, "NEW");
    assert.deepEqual(created.statusEvents.map((event) => event.toStatus), ["NEW"]);
    const matchingArea = await app.request.findMany({
      where: { id: requestId, ...staffRequestWhere({ page: 1, area: "andheri" }) },
      select: { id: true },
    });
    assert.deepEqual(matchingArea.map((row) => row.id), [requestId]);
    const otherArea = await app.request.findMany({
      where: { id: requestId, ...staffRequestWhere({ page: 1, area: "Baner" }) },
      select: { id: true },
    });
    assert.deepEqual(otherArea, []);
    await assert.rejects(app.statusEvent.create({ data: {
      requestId, fromStatus: "NEW", toStatus: "NEW", changedById: staffId,
    } }));

    await app.$transaction((tx) => transitionRequestStatusInTransaction(tx, {
      requestId: requestId!, status: "CONTACTED", staffId,
    }));
    const assignment = await app.$transaction((tx) => assignProviderInTransaction(tx, {
      requestId: requestId!, providerId, staffId,
    }));
    await app.$transaction((tx) => transitionRequestStatusInTransaction(tx, {
      requestId: requestId!, status: "MATCHED", staffId,
    }));
    const detail = await app.request.findUniqueOrThrow({ where: { id: requestId }, select: requestDetailSelect });
    assert.equal(detail.status, "MATCHED");
    assert.equal(detail.assignments.length, 1);
    assert.equal(detail.statusEvents.length, 3);

    await assert.rejects(app.assignment.update({ where: { id: assignment.id }, data: { providerId } }));
    await assert.rejects(app.assignment.delete({ where: { id: assignment.id } }));
    await assert.rejects(app.statusEvent.update({ where: { id: detail.statusEvents[0].id }, data: { toStatus: "CLOSED" } }));
    await assert.rejects(app.statusEvent.delete({ where: { id: detail.statusEvents[0].id } }));
    await assert.rejects(app.staff.update({ where: { id: staffId }, data: { isActive: false } }));
    await assert.rejects(app.staff.create({ data: {
      email: `forged-${staffId}@example.invalid`, passwordHash: "forged",
    } }));
    await assert.rejects(app.provider.update({ where: { id: providerId }, data: { isActive: false } }));
    await assert.rejects(app.request.delete({ where: { id: requestId } }));
    assert.equal(await app.assignment.count({ where: { requestId } }), 1);
    assert.equal(await app.statusEvent.count({ where: { requestId } }), 3);
  } finally {
    if (requestId) {
      await admin.assignment.deleteMany({ where: { requestId } });
      await admin.statusEvent.deleteMany({ where: { requestId } });
      await admin.request.deleteMany({ where: { id: requestId } });
    }
    await admin.provider.deleteMany({ where: { id: providerId } });
    await admin.staff.deleteMany({ where: { id: staffId } });
    await app.$disconnect();
    await admin.$disconnect();
  }
});
