import assert from "node:assert/strict";
import test from "node:test";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";
import {
  getProtectedRequestDetail,
  isRequestId,
  requestDetailSelect,
  type RequestDetailRecord,
} from "../lib/staff-request-detail.ts";
import { staffRequestDetailResponse } from "../lib/staff-request-detail-response.ts";

const id = "30000000-0000-4000-8000-000000000001";
const staff = async () => ({ id: "staff-id", email: "staff@example.invalid" });
const instant = (value: string) => new Date(value);

function record(): RequestDetailRecord {
  return {
    id,
    name: "Asha",
    phone: "9876543210",
    serviceType: "PLUMBING",
    city: "Mumbai",
    area: "Andheri",
    preferredDate: instant("2026-12-31T00:00:00.000Z"),
    language: "HINDI",
    notes: null,
    status: "MATCHED",
    createdAt: instant("2026-12-30T18:30:00.000Z"),
    updatedAt: instant("2026-12-31T08:00:00.000Z"),
    statusEvents: [
      { id: "e1", fromStatus: null, toStatus: "NEW", createdAt: instant("2026-12-30T18:30:00.000Z"), changedBy: null },
      { id: "e2", fromStatus: "NEW", toStatus: "MATCHED", createdAt: instant("2026-12-31T08:00:00.000Z"), changedBy: { email: "agent@example.invalid" } },
    ],
    assignments: [
      { id: "a1", assignedAt: instant("2026-12-31T07:00:00.000Z"), assignedBy: { email: "agent@example.invalid" }, provider: { id: "p1", name: "First", phone: "1111111111", serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", language: "HINDI", isActive: true } },
      { id: "a2", assignedAt: instant("2026-12-31T08:00:00.000Z"), assignedBy: { email: "agent@example.invalid" }, provider: { id: "p2", name: "Current", phone: "2222222222", serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", language: "HINDI", isActive: false } },
    ],
  };
}

test("approved staff retrieves selected detail and serialized histories", async () => {
  const result = await getProtectedRequestDetail(id, staff, async (value) => {
    assert.equal(value, id);
    return record();
  });
  assert.equal(result.kind, "ok");
  if (result.kind !== "ok") return;
  assert.equal(result.detail.preferredDate, "2026-12-31");
  assert.equal(result.detail.createdAt, "2026-12-30T18:30:00.000Z");
  assert.deepEqual(result.detail.statusEvents.map((event) => event.toStatus), ["NEW", "MATCHED"]);
  assert.equal(result.detail.statusEvents[0].fromStatus, null);
  assert.equal(result.detail.statusEvents[0].changedBy, null);
  assert.deepEqual(result.detail.assignments.map((assignment) => assignment.provider.name), ["First", "Current"]);
  assert.equal(result.detail.currentAssignment?.provider.name, "Current");
  assert.equal(result.detail.currentAssignment?.assignedBy.email, "agent@example.invalid");
});

test("query orders histories chronologically with stable UUID tie breakers", () => {
  assert.deepEqual(requestDetailSelect.statusEvents.orderBy, [{ createdAt: "asc" }, { id: "asc" }]);
  assert.deepEqual(requestDetailSelect.assignments.orderBy, [{ assignedAt: "asc" }, { id: "asc" }]);
});

test("anonymous and unapproved users are denied before querying customer data", async () => {
  for (const code of ["UNAUTHENTICATED", "FORBIDDEN"] as const) {
    let queried = false;
    const response = await staffRequestDetailResponse(
      id,
      async () => { throw new StaffAuthorizationError(code); },
      async () => { queried = true; return record(); },
    );
    assert.equal(response.status, code === "UNAUTHENTICATED" ? 401 : 403);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
    assert.equal((await response.json()).error.code, code);
    assert.equal(queried, false);
  }
});

test("malformed and nonexistent IDs receive 400 and 404 after authorization", async () => {
  assert.equal(isRequestId(id), true);
  for (const badId of ["bad", "1", "../../staff", "", "30000000-0000-4000-8000-00000000000g"]) {
    let queried = false;
    const response = await staffRequestDetailResponse(badId, staff, async () => { queried = true; return record(); });
    assert.equal(response.status, 400);
    assert.equal(queried, false);
  }
  const response = await staffRequestDetailResponse(id, staff, async () => null);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, "NOT_FOUND");
});

test("empty histories yield an unassigned state", async () => {
  const empty = { ...record(), statusEvents: [], assignments: [] };
  const response = await staffRequestDetailResponse(id, staff, async () => empty);
  assert.equal(response.status, 200);
  const detail = await response.json();
  assert.deepEqual(detail.statusEvents, []);
  assert.deepEqual(detail.assignments, []);
  assert.equal(detail.currentAssignment, null);
  assert.equal(detail.preferredDate, "2026-12-31");
});

test("protected detail GET reflects a committed status change on the next read", async () => {
  let current = record();
  const find = async () => current;
  const before = await staffRequestDetailResponse(id, staff, find);
  assert.equal((await before.json()).status, "MATCHED");
  current = {
    ...current,
    status: "CLOSED",
    updatedAt: instant("2026-12-31T09:00:00.000Z"),
    statusEvents: [...current.statusEvents, {
      id: "e3", fromStatus: "MATCHED", toStatus: "CLOSED",
      createdAt: instant("2026-12-31T09:00:00.000Z"),
      changedBy: { email: "agent@example.invalid" },
    }],
  };
  const after = await staffRequestDetailResponse(id, staff, find);
  assert.equal(after.headers.get("Cache-Control"), "private, no-store");
  const updated = await after.json();
  assert.equal(updated.status, "CLOSED");
  assert.equal(updated.statusEvents.at(-1).toStatus, "CLOSED");
});

test("database errors return a generic 500 response", async () => {
  const original = console.error;
  console.error = () => {};
  try {
    const response = await staffRequestDetailResponse(id, staff, async () => { throw new Error("db failed"); });
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error.code, "SERVER_ERROR");
  } finally {
    console.error = original;
  }
});
