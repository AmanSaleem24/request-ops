import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "../generated/prisma/client.ts";
import { RequestStatus } from "../generated/prisma/enums.ts";
import { requestStatusResponse } from "../lib/request-status-response.ts";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";
import { nextRequestStatus, StatusTransitionError, validateStatusTransition } from "../lib/status-transition.ts";
import { transitionRequestStatusInTransaction } from "../lib/transition-request-status.ts";

const requestId = "20000000-0000-4000-8000-000000000001";
const staffId = "30000000-0000-4000-8000-000000000001";
const staff = async () => ({ id: staffId, email: "ops@example.invalid" });
const url = `http://localhost/api/staff/requests/${requestId}/status`;

function patch(body: string, contentType = "application/json") {
  return new Request(url, { method: "PATCH", headers: { "Content-Type": contentType, origin: "http://localhost" }, body });
}

test("only immediately following statuses are valid", () => {
  assert.deepEqual(nextRequestStatus, {
    NEW: "CONTACTED", CONTACTED: "MATCHED", MATCHED: "CLOSED", CLOSED: null,
  });
  for (const [from, to] of [
    [RequestStatus.NEW, RequestStatus.CONTACTED],
    [RequestStatus.CONTACTED, RequestStatus.MATCHED],
    [RequestStatus.MATCHED, RequestStatus.CLOSED],
  ] as const) {
    assert.doesNotThrow(() => validateStatusTransition(from, to, true));
  }
  for (const from of Object.values(RequestStatus)) {
    for (const to of Object.values(RequestStatus)) {
      if (nextRequestStatus[from] === to) continue;
      assert.throws(() => validateStatusTransition(from, to, true), (error) =>
        error instanceof StatusTransitionError && error.code === "INVALID_TRANSITION",
      );
    }
  }
});

test("matching requires a provider assignment", () => {
  assert.doesNotThrow(() => validateStatusTransition(RequestStatus.NEW, RequestStatus.CONTACTED, false));
  assert.throws(() => validateStatusTransition(RequestStatus.CONTACTED, RequestStatus.MATCHED, false), (error) =>
    error instanceof StatusTransitionError && error.code === "PROVIDER_REQUIRED",
  );
  assert.doesNotThrow(() => validateStatusTransition(RequestStatus.CONTACTED, RequestStatus.MATCHED, true));
});

test("status API accepts only verified staff and forwards their ID", async () => {
  const response = await requestStatusResponse(patch('{"status":"CONTACTED"}'), requestId, staff, async (input) => {
    assert.deepEqual(input, { requestId, status: RequestStatus.CONTACTED, staffId });
    return {
      requestId, previousStatus: RequestStatus.NEW, status: RequestStatus.CONTACTED,
      updatedAt: new Date("2026-12-31T09:00:00.000Z"),
      statusEventId: "event-id", changedAt: new Date("2026-12-31T09:00:00.001Z"),
    };
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    requestId, previousStatus: "NEW", status: "CONTACTED",
    updatedAt: "2026-12-31T09:00:00.000Z", statusEventId: "event-id",
    changedAt: "2026-12-31T09:00:00.001Z",
  });
});

test("anonymous and unapproved users are denied before status writes", async () => {
  for (const code of ["UNAUTHENTICATED", "FORBIDDEN"] as const) {
    let called = false;
    const response = await requestStatusResponse(patch('{"status":"CONTACTED"}'), requestId,
      async () => { throw new StaffAuthorizationError(code); },
      async () => { called = true; throw new Error("must not write"); });
    assert.equal(response.status, code === "UNAUTHENTICATED" ? 401 : 403);
    assert.equal((await response.json()).error.code, code);
    assert.equal(called, false);
  }
});

test("invalid UUID, malformed JSON, bad status, and extra fields return 400", async () => {
  const cases = [
    ["bad", '{"status":"CONTACTED"}', "application/json"],
    [requestId, "{", "application/json"],
    [requestId, '{"status":"PENDING"}', "application/json"],
    [requestId, '{"status":"CONTACTED","changedById":"forged"}', "application/json"],
    [requestId, '{"status":"CONTACTED"}', "text/plain"],
  ];
  for (const [id, body, mediaType] of cases) {
    let called = false;
    const response = await requestStatusResponse(patch(body, mediaType), id, staff,
      async () => { called = true; throw new Error("must not write"); });
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal(called, false);
  }
});

test("status API rejects cross-origin and oversized mutations before writes", async () => {
  let calls = 0;
  const change = async (): Promise<never> => { calls++; throw new Error("must not write"); };
  const foreign = new Request(url, {
    method: "PATCH", headers: { origin: "https://other.example.invalid", "content-type": "application/json" },
    body: '{"status":"CONTACTED"}',
  });
  assert.equal((await requestStatusResponse(foreign, requestId, staff, change)).status, 403);
  assert.equal((await requestStatusResponse(patch(JSON.stringify({ status: "CONTACTED", padding: "x".repeat(2000) })), requestId, staff, change)).status, 413);
  assert.equal(calls, 0);
});

test("missing requests return 404, rule conflicts 409, unexpected errors generic 500", async () => {
  const missing = await requestStatusResponse(patch('{"status":"CONTACTED"}'), requestId, staff,
    async () => { throw new StatusTransitionError("REQUEST_NOT_FOUND", "Request not found."); });
  assert.equal(missing.status, 404);
  const conflict = await requestStatusResponse(patch('{"status":"MATCHED"}'), requestId, staff,
    async () => { throw new StatusTransitionError("PROVIDER_REQUIRED", "Assign a provider before matching."); });
  assert.equal(conflict.status, 409);
  const original = console.error;
  console.error = () => {};
  try {
    const failed = await requestStatusResponse(patch('{"status":"CONTACTED"}'), requestId, staff,
      async () => { throw new Error("private database detail"); });
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { error: { code: "SERVER_ERROR", message: "Unable to change request status." } });
  } finally { console.error = original; }
});

function fakeTransaction(initialStatus: RequestStatus | null, hasAssignment = false, failEvent = false) {
  let status = initialStatus;
  const calls: string[] = [];
  let createdEvent: Record<string, unknown> | null = null;
  const tx = {
    $queryRaw: async (parts: TemplateStringsArray) => {
      const sql = parts.join("?");
      if (sql.includes('FROM "Request"')) {
        calls.push("lock request");
        return status ? [{ status }] : [];
      }
      calls.push("activity clock");
      return [{ occurredAt: new Date("2026-12-31T10:00:00.000Z") }];
    },
    assignment: {
      findFirst: async () => {
        calls.push("latest assignment");
        return hasAssignment ? { providerId: "provider-id" } : null;
      },
    },
    request: {
      update: async ({ data }: { data: { status: RequestStatus } }) => {
        calls.push("update request");
        status = data.status;
        return { status, updatedAt: new Date("2026-12-31T10:00:00.000Z") };
      },
    },
    statusEvent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        calls.push("insert event");
        if (failEvent) throw new Error("event insert failed");
        createdEvent = data;
        return { id: "event-id", createdAt: data.createdAt };
      },
    },
  } as unknown as Prisma.TransactionClient;
  return { tx, calls, getStatus: () => status, getEvent: () => createdEvent };
}

test("transaction locks request and writes status plus actor audit event", async () => {
  const fake = fakeTransaction(RequestStatus.CONTACTED, true);
  await transitionRequestStatusInTransaction(fake.tx, { requestId, status: RequestStatus.MATCHED, staffId });
  assert.deepEqual(fake.calls, ["lock request", "latest assignment", "update request", "activity clock", "insert event"]);
  assert.equal(fake.getStatus(), RequestStatus.MATCHED);
  assert.deepEqual(fake.getEvent(), {
    requestId, fromStatus: RequestStatus.CONTACTED, toStatus: RequestStatus.MATCHED,
    changedById: staffId, createdAt: new Date("2026-12-31T10:00:00.000Z"),
  });
});

test("transaction does not write for missing request or unmet provider requirement", async () => {
  for (const fake of [fakeTransaction(null), fakeTransaction(RequestStatus.CONTACTED, false)]) {
    await assert.rejects(transitionRequestStatusInTransaction(fake.tx, {
      requestId, status: RequestStatus.MATCHED, staffId,
    }));
    assert.equal(fake.calls.includes("update request"), false);
    assert.equal(fake.calls.includes("insert event"), false);
  }
});
