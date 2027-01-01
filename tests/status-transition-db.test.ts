import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { assignProviderInTransaction, AssignmentRuleError } from "../lib/assign-provider.ts";
import { postgresStream } from "../lib/pg-stream.ts";
import { StatusTransitionError } from "../lib/status-transition.ts";
import { transitionRequestStatusInTransaction } from "../lib/transition-request-status.ts";

test("PostgreSQL status transitions are atomic and serialize competing writers", {
  skip: process.env.RUN_DB_INTEGRATION !== "1",
}, async () => {
  const { config } = await import("dotenv");
  config({ path: ".env.admin", quiet: true });
  const { PrismaClient } = await import("../generated/prisma/client.ts");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const adminUrl = process.env.DATABASE_URL!;
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, stream: postgresStream(adminUrl) }) });
  const staffId = randomUUID();
  const providerA = randomUUID();
  const providerB = randomUUID();
  const requestId = randomUUID();
  const rollbackId = randomUUID();
  const concurrentId = randomUUID();
  const requestIds = [requestId, rollbackId, concurrentId];
  const transactionOptions = { maxWait: 30_000, timeout: 20_000 };

  async function createRequest(id: string) {
    await prisma.request.create({ data: {
      id, name: "Status test", phone: "9000000000", serviceType: "PLUMBING",
      city: "Mumbai", area: "Andheri", preferredDate: new Date("2027-01-01T00:00:00.000Z"),
      language: "HINDI", statusEvents: { create: { toStatus: "NEW" } },
    } });
  }
  function transition(id: string, status: "CONTACTED" | "MATCHED" | "CLOSED", actor = staffId) {
    return prisma.$transaction((tx) => transitionRequestStatusInTransaction(tx, {
      requestId: id, status, staffId: actor,
    }), transactionOptions);
  }
  function assign(id: string, providerId: string) {
    return prisma.$transaction((tx) => assignProviderInTransaction(tx, {
      requestId: id, providerId, staffId,
    }), transactionOptions);
  }

  try {
    await prisma.staff.create({ data: {
      id: staffId, email: `status-test-${staffId}@example.invalid`, passwordHash: "test-only",
    } });
    for (const [id, name] of [[providerA, "First"], [providerB, "Second"]]) {
      await prisma.provider.create({ data: {
        id, name, phone: "9000000000", serviceType: "PLUMBING", city: "Mumbai",
        area: "Andheri", language: "HINDI",
      } });
    }
    for (const id of requestIds) await createRequest(id);

    const contacted = await transition(requestId, "CONTACTED");
    assert.equal(contacted.previousStatus, "NEW");
    assert.equal(contacted.status, "CONTACTED");
    const contactedEvent = await prisma.statusEvent.findUniqueOrThrow({ where: { id: contacted.statusEventId } });
    assert.deepEqual({
      from: contactedEvent.fromStatus, to: contactedEvent.toStatus, actor: contactedEvent.changedById,
    }, { from: "NEW", to: "CONTACTED", actor: staffId });
    await assert.rejects(transition(requestId, "MATCHED"), (error) =>
      error instanceof StatusTransitionError && error.code === "PROVIDER_REQUIRED");
    assert.equal(await prisma.statusEvent.count({ where: { requestId } }), 2);

    const firstAssignment = await assign(requestId, providerA);
    const matched = await transition(requestId, "MATCHED");
    assert.ok(matched.changedAt > firstAssignment.assignedAt);
    assert.equal((await prisma.request.findUniqueOrThrow({ where: { id: requestId } })).status, "MATCHED");

    // Force the audit insert to fail after Request.status is updated.
    await assert.rejects(transition(rollbackId, "CONTACTED", randomUUID()));
    assert.equal((await prisma.request.findUniqueOrThrow({ where: { id: rollbackId } })).status, "NEW");
    assert.deepEqual((await prisma.statusEvent.findMany({ where: { requestId: rollbackId } })).map((event) => event.toStatus), ["NEW"]);

    const attempts = await Promise.allSettled([
      transition(concurrentId, "CONTACTED"),
      transition(concurrentId, "CONTACTED"),
    ]);
    assert.equal(attempts.filter((attempt) => attempt.status === "fulfilled").length, 1);
    assert.equal(attempts.filter((attempt) => attempt.status === "rejected" &&
      attempt.reason instanceof StatusTransitionError && attempt.reason.code === "INVALID_TRANSITION").length, 1);
    assert.equal((await prisma.request.findUniqueOrThrow({ where: { id: concurrentId } })).status, "CONTACTED");
    assert.equal(await prisma.statusEvent.count({ where: { requestId: concurrentId, toStatus: "CONTACTED" } }), 1);

    let releaseClosure!: () => void;
    let closureLocked!: () => void;
    const holdClosure = new Promise<void>((resolve) => { releaseClosure = resolve; });
    const acquired = new Promise<void>((resolve) => { closureLocked = resolve; });
    const closure = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Request" WHERE "id" = ${requestId}::uuid FOR UPDATE`;
      closureLocked();
      await holdClosure;
      return transitionRequestStatusInTransaction(tx, { requestId, status: "CLOSED", staffId });
    }, transactionOptions);
    await acquired;
    let assignmentSettled = false;
    const competingAssignment = assign(requestId, providerB).finally(() => { assignmentSettled = true; });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(assignmentSettled, false, "assignment must wait for the status transaction's request lock");
    releaseClosure();
    const closed = await closure;
    assert.equal(closed.status, "CLOSED");
    await assert.rejects(competingAssignment, (error) =>
      error instanceof AssignmentRuleError && error.code === "REQUEST_CLOSED");
    assert.equal(await prisma.assignment.count({ where: { requestId } }), 1);
    await assert.rejects(transition(requestId, "CLOSED"));
    assert.deepEqual(
      (await prisma.statusEvent.findMany({ where: { requestId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })).map((event) => event.toStatus),
      ["NEW", "CONTACTED", "MATCHED", "CLOSED"],
    );
  } finally {
    await prisma.assignment.deleteMany({ where: { requestId: { in: requestIds } } });
    await prisma.statusEvent.deleteMany({ where: { requestId: { in: requestIds } } });
    await prisma.request.deleteMany({ where: { id: { in: requestIds } } });
    await prisma.provider.deleteMany({ where: { id: { in: [providerA, providerB] } } });
    await prisma.staff.deleteMany({ where: { id: staffId } });
    await prisma.$disconnect();
  }
});
