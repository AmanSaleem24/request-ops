import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { assignProviderInTransaction, AssignmentRuleError } from "../lib/assign-provider.ts";
import { postgresStream } from "../lib/pg-stream.ts";

test("PostgreSQL assignment transaction preserves history and serializes closure", {
  skip: process.env.RUN_DB_INTEGRATION !== "1",
}, async () => {
  const { config } = await import("dotenv");
  config({ path: ".env.admin", quiet: true });
  const { PrismaClient } = await import("../generated/prisma/client.ts");
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const adminUrl = process.env.DATABASE_URL!;
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, stream: postgresStream(adminUrl) }) });
  const requestId = randomUUID();
  const staffId = randomUUID();
  const providerA = randomUUID();
  const providerB = randomUUID();
  const transactionOptions = { maxWait: 30_000, timeout: 20_000 };

  try {
    await prisma.staff.create({ data: {
      id: staffId, email: `assignment-test-${staffId}@example.invalid`, passwordHash: "test-only",
    } });
    for (const [id, name] of [[providerA, "Provider A"], [providerB, "Provider B"]]) {
      await prisma.provider.create({ data: {
        id, name, phone: "9000000000", serviceType: "PLUMBING", city: "Mumbai",
        area: "Andheri", language: "HINDI", isActive: true,
      } });
    }
    await prisma.request.create({ data: {
      id: requestId, name: "Assignment test", phone: "9000000000",
      serviceType: "PLUMBING", city: "Mumbai", area: "Andheri",
      preferredDate: new Date("2027-01-01T00:00:00.000Z"), language: "HINDI",
    } });

    const assign = (providerId: string, actor = staffId) => prisma.$transaction(
      (tx) => assignProviderInTransaction(tx, { requestId, providerId, staffId: actor }),
      transactionOptions,
    );
    const first = await assign(providerA);
    await assert.rejects(assign(providerA), (error) =>
      error instanceof AssignmentRuleError && error.code === "ALREADY_ASSIGNED");
    await assert.rejects(assign(providerB, randomUUID()));
    assert.equal(await prisma.assignment.count({ where: { requestId } }), 1);

    const second = await assign(providerB);
    assert.ok(second.assignedAt > first.assignedAt);
    const history = await prisma.assignment.findMany({
      where: { requestId }, orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
      select: { providerId: true, assignedById: true },
    });
    assert.deepEqual(history.map((entry) => entry.providerId), [providerA, providerB]);
    assert.ok(history.every((entry) => entry.assignedById === staffId));
    assert.equal((await prisma.request.findUniqueOrThrow({ where: { id: requestId }, select: { status: true } })).status, "NEW");

    let releaseClosure!: () => void;
    let closureLocked!: () => void;
    const holdClosure = new Promise<void>((resolve) => { releaseClosure = resolve; });
    const acquired = new Promise<void>((resolve) => { closureLocked = resolve; });
    const closure = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Request" WHERE "id" = ${requestId}::uuid FOR UPDATE`;
      closureLocked();
      await holdClosure;
      await tx.request.update({ where: { id: requestId }, data: { status: "CLOSED" } });
    }, transactionOptions);
    await acquired;
    let assignmentSettled = false;
    const competingAssignment = assign(providerA).finally(() => { assignmentSettled = true; });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(assignmentSettled, false, "assignment must wait for the request row lock");
    releaseClosure();
    await closure;
    await assert.rejects(competingAssignment, (error) =>
      error instanceof AssignmentRuleError && error.code === "REQUEST_CLOSED");
    assert.equal(await prisma.assignment.count({ where: { requestId } }), 2);
  } finally {
    await prisma.assignment.deleteMany({ where: { requestId } });
    await prisma.request.deleteMany({ where: { id: requestId } });
    await prisma.provider.deleteMany({ where: { id: { in: [providerA, providerB] } } });
    await prisma.staff.deleteMany({ where: { id: staffId } });
    await prisma.$disconnect();
  }
});
