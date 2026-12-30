import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../generated/prisma/client.ts";
import {
  Language,
  RequestStatus,
  ServiceType,
} from "../generated/prisma/enums.ts";
import { createPublicRequest } from "../lib/create-public-request.ts";
import {
  publicRequestSchema,
  todayInIndia,
} from "../lib/request-validation.ts";

type Call = { model: "request" | "statusEvent"; data: Record<string, unknown> };
type TestTransaction = {
  request: {
    create: (args: {
      data: Record<string, unknown>;
    }) => Promise<{ id: string }>;
  };
  statusEvent: {
    create: (args: { data: Record<string, unknown> }) => Promise<void>;
  };
};

function fakeDatabase(failStatusEvent = false) {
  const committed: Call[] = [];
  let transactionCount = 0;
  const db = {
    $transaction: async (
      callback: (tx: TestTransaction) => Promise<string>,
    ) => {
      transactionCount += 1;
      const staged: Call[] = [];
      const tx: TestTransaction = {
        request: {
          create: async ({ data }) => {
            staged.push({ model: "request", data });
            return { id: "30000000-0000-4000-8000-000000000001" };
          },
        },
        statusEvent: {
          create: async ({ data }) => {
            if (failStatusEvent) throw new Error("status event write failed");
            staged.push({ model: "statusEvent", data });
          },
        },
      };
      const result = await callback(tx);
      committed.push(...staged);
      return result;
    },
  } as unknown as Pick<PrismaClient, "$transaction">;

  return { db, committed, getTransactionCount: () => transactionCount };
}

function parsedRequest() {
  return publicRequestSchema.parse({
    name: "Asha Mehta",
    phone: "+91 9876543210",
    serviceType: ServiceType.PLUMBING,
    city: "Mumbai",
    area: "Andheri West",
    preferredDate: todayInIndia(),
    language: Language.HINDI,
  });
}

test("creates a NEW request and initial status event in one transaction", async () => {
  const { db, committed, getTransactionCount } = fakeDatabase();
  const id = await createPublicRequest(parsedRequest(), db);

  assert.equal(id, "30000000-0000-4000-8000-000000000001");
  assert.equal(getTransactionCount(), 1);
  assert.deepEqual(
    committed.map((call) => call.model),
    ["request", "statusEvent"],
  );
  assert.equal(committed[0].data.status, RequestStatus.NEW);
  assert.equal(committed[0].data.phone, "9876543210");
  assert.equal(
    (committed[0].data.preferredDate as Date).toISOString(),
    `${todayInIndia()}T00:00:00.000Z`,
  );
  assert.equal(committed[1].data.requestId, id);
  assert.equal(committed[1].data.toStatus, RequestStatus.NEW);
  assert.equal(committed[1].data.changedById, null);
});

test("does not commit a request if its status event fails", async () => {
  const { db, committed, getTransactionCount } = fakeDatabase(true);
  await assert.rejects(
    createPublicRequest(parsedRequest(), db),
    /status event write failed/,
  );
  assert.equal(getTransactionCount(), 1);
  assert.deepEqual(committed, []);
});
