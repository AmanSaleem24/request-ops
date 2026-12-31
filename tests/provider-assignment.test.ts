import assert from "node:assert/strict";
import test from "node:test";
import type { Prisma } from "../generated/prisma/client.ts";
import { AssignmentRuleError, assignProviderInTransaction } from "../lib/assign-provider.ts";
import { databaseUuid } from "../lib/assignment-validation.ts";
import { eligibleProviderWhere, getProtectedEligibleProviders, providerRank } from "../lib/eligible-providers.ts";
import { providerAssignmentResponse } from "../lib/provider-assignment-response.ts";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";

const requestId = "20000000-0000-4000-8000-000000000001";
const providerId = "10000000-0000-4000-8000-000000000001";
const otherProviderId = "10000000-0000-4000-8000-000000000002";
const staff = async () => ({ id: "30000000-0000-4000-8000-000000000001", email: "staff@example.invalid" });
const url = "http://localhost/api/staff/requests/20000000-0000-4000-8000-000000000001/assignments";

function post(body: string, contentType = "application/json") {
  return new Request(url, { method: "POST", headers: { "content-type": contentType, origin: "http://localhost" }, body });
}

test("assignment API uses verified staff ID and returns safe details", async () => {
  const response = await providerAssignmentResponse(
    post(JSON.stringify({ providerId })), requestId, staff,
    async (input) => {
      assert.deepEqual(input, { requestId, providerId, staffId: (await staff()).id });
      return { id: "assignment-id", providerId, assignedAt: new Date("2026-12-31T10:00:00.000Z") };
    },
  );
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), { assignment: {
    id: "assignment-id", providerId, assignedAt: "2026-12-31T10:00:00.000Z",
  } });
});

test("anonymous and unapproved users are denied before assignment", async () => {
  for (const code of ["UNAUTHENTICATED", "FORBIDDEN"] as const) {
    let called = false;
    const response = await providerAssignmentResponse(
      post(JSON.stringify({ providerId })), requestId,
      async () => { throw new StaffAuthorizationError(code); },
      async () => { called = true; throw new Error("must not assign"); },
    );
    assert.equal(response.status, code === "UNAUTHENTICATED" ? 401 : 403);
    assert.equal((await response.json()).error.code, code);
    assert.equal(called, false);
  }
});

test("malformed IDs, JSON, media type, and extra fields are rejected", async () => {
  const bad = [
    ["bad", JSON.stringify({ providerId }), "application/json"],
    [requestId, JSON.stringify({ providerId: "bad" }), "application/json"],
    [requestId, JSON.stringify({ providerId, assignedById: "attacker" }), "application/json"],
    [requestId, "{", "application/json"],
    [requestId, JSON.stringify({ providerId }), "text/plain"],
  ];
  for (const [id, body, contentType] of bad) {
    let called = false;
    const response = await providerAssignmentResponse(post(body, contentType), id, staff, async () => {
      called = true;
      throw new Error("must not assign");
    });
    assert.equal(response.status, 400);
    assert.equal(called, false);
  }
  assert.equal(databaseUuid.safeParse(providerId).success, true);
});

test("assignment API rejects cross-origin and oversized mutations before writes", async () => {
  let calls = 0;
  const create = async (): Promise<never> => { calls++; throw new Error("must not assign"); };
  const foreign = new Request(url, {
    method: "POST", headers: { origin: "https://other.example.invalid", "content-type": "application/json" },
    body: JSON.stringify({ providerId }),
  });
  assert.equal((await providerAssignmentResponse(foreign, requestId, staff, create)).status, 403);
  assert.equal((await providerAssignmentResponse(post(JSON.stringify({ providerId, padding: "x".repeat(2000) })), requestId, staff, create)).status, 413);
  assert.equal(calls, 0);
});

type FakeState = {
  request: { status: string; serviceType: string } | null;
  provider: { isActive: boolean; serviceType: string } | null;
  assignments: { id: string; providerId: string; assignedAt: Date }[];
  failCreate?: boolean;
};

function fakeTransaction(state: FakeState) {
  const calls: string[] = [];
  const tx = {
    $queryRaw: async (parts: TemplateStringsArray) => {
      const sql = parts.join("?");
      if (sql.includes('FROM "Request"')) {
        calls.push("lock request");
        return state.request ? [state.request] : [];
      }
      if (sql.includes("servops_lock_provider_for_assignment")) {
        calls.push("lock provider");
        return state.provider ? [state.provider] : [];
      }
      calls.push("assignment clock");
      return [{ occurredAt: new Date("2026-12-31T10:00:00.000Z") }];
    },
    assignment: {
      findFirst: async () => {
        calls.push("latest assignment");
        return state.assignments.at(-1) ?? null;
      },
      create: async ({ data }: { data: { providerId: string; assignedAt: Date; assignedById: string } }) => {
        calls.push("create assignment");
        if (state.failCreate) throw new Error("insert failed");
        const assignment = { id: `a${state.assignments.length + 1}`, providerId: data.providerId, assignedAt: data.assignedAt };
        state.assignments.push(assignment);
        return assignment;
      },
    },
  } as unknown as Prisma.TransactionClient;
  return { tx, calls };
}

const input = { requestId, providerId, staffId: "30000000-0000-4000-8000-000000000001" };
function state(): FakeState {
  return { request: { status: "NEW", serviceType: "PLUMBING" }, provider: { isActive: true, serviceType: "PLUMBING" }, assignments: [] };
}

test("successful assignment locks and rechecks rows, preserving status and history", async () => {
  const data = state();
  const { tx, calls } = fakeTransaction(data);
  await assignProviderInTransaction(tx, input);
  assert.deepEqual(calls, ["lock request", "lock provider", "latest assignment", "assignment clock", "create assignment"]);
  assert.equal(data.request?.status, "NEW");
  assert.equal(data.assignments.length, 1);
  data.assignments[0].providerId = otherProviderId;
  await assignProviderInTransaction(tx, input);
  assert.deepEqual(data.assignments.map((assignment) => assignment.providerId), [otherProviderId, providerId]);
});

test("NEW, CONTACTED, and MATCHED requests can receive assignments", async () => {
  for (const status of ["NEW", "CONTACTED", "MATCHED"]) {
    const data = state();
    data.request!.status = status;
    await assignProviderInTransaction(fakeTransaction(data).tx, input);
    assert.equal(data.assignments.length, 1);
    assert.equal(data.request!.status, status);
  }
});

test("missing, closed, inactive, mismatched and duplicate assignments create nothing", async () => {
  const cases: Array<{ change: (data: FakeState) => void; code: string }> = [
    { change: (data) => { data.request = null; }, code: "REQUEST_NOT_FOUND" },
    { change: (data) => { data.provider = null; }, code: "PROVIDER_NOT_FOUND" },
    { change: (data) => { data.request!.status = "CLOSED"; }, code: "REQUEST_CLOSED" },
    { change: (data) => { data.provider!.isActive = false; }, code: "PROVIDER_INACTIVE" },
    { change: (data) => { data.provider!.serviceType = "ELECTRICAL"; }, code: "SERVICE_MISMATCH" },
    { change: (data) => { data.assignments.push({ id: "a0", providerId, assignedAt: new Date() }); }, code: "ALREADY_ASSIGNED" },
  ];
  for (const { change, code } of cases) {
    const data = state();
    change(data);
    const before = data.assignments.length;
    const { tx } = fakeTransaction(data);
    await assert.rejects(assignProviderInTransaction(tx, input), (error) =>
      error instanceof AssignmentRuleError && error.code === code,
    );
    assert.equal(data.assignments.length, before);
  }
});

test("business conflicts map to 404 or 409; unexpected failures are generic 500", async () => {
  const missing = await providerAssignmentResponse(post(JSON.stringify({ providerId })), requestId, staff,
    async () => { throw new AssignmentRuleError("PROVIDER_NOT_FOUND", "Provider not found."); });
  assert.equal(missing.status, 404);
  const conflict = await providerAssignmentResponse(post(JSON.stringify({ providerId })), requestId, staff,
    async () => { throw new AssignmentRuleError("REQUEST_CLOSED", "Closed requests cannot receive assignments."); });
  assert.equal(conflict.status, 409);
  const original = console.error;
  console.error = () => {};
  try {
    const failed = await providerAssignmentResponse(post(JSON.stringify({ providerId })), requestId, staff,
      async () => { throw new Error("private database detail"); });
    assert.equal(failed.status, 500);
    assert.deepEqual(await failed.json(), { error: { code: "SERVER_ERROR", message: "Unable to assign provider." } });
  } finally { console.error = original; }
});

test("provider retrieval checks staff and prefers same area, then city", async () => {
  assert.deepEqual(eligibleProviderWhere("PLUMBING"), { isActive: true, serviceType: "PLUMBING" });
  const options = [
    { id: "3", name: "Third", city: "Pune", area: "Baner", language: "HINDI" },
    { id: "2", name: "Second", city: "Mumbai", area: "Bandra", language: "ENGLISH" },
    { id: "1", name: "First", city: "Mumbai", area: "Andheri", language: "HINDI" },
  ];
  assert.equal(providerRank(options[2], "mumbai", "andheri"), 0);
  for (const code of ["UNAUTHENTICATED", "FORBIDDEN"] as const) {
    let queried = false;
    await assert.rejects(
      getProtectedEligibleProviders({ serviceType: "PLUMBING", city: "Mumbai", area: "Andheri" },
        async () => { throw new StaffAuthorizationError(code); },
        async () => { queried = true; return options; }),
      (error) => error instanceof StaffAuthorizationError && error.code === code,
    );
    assert.equal(queried, false);
  }
  const result = await getProtectedEligibleProviders(
    { serviceType: "PLUMBING", city: "Mumbai", area: "Andheri" }, staff,
    async (serviceType) => { assert.equal(serviceType, "PLUMBING"); return options; },
  );
  assert.deepEqual(result.map((provider) => provider.id), ["1", "2", "3"]);
});
