import assert from "node:assert/strict";
import test from "node:test";
import { getStatusCounts, statusCardHref } from "../lib/status-dashboard.ts";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";

const staff = async () => ({ id: "staff", email: "staff@example.invalid" });
test("status dashboard fills missing groups and links to each filter", async () => {
  const counts = await getStatusCounts(staff, async () => [{ status: "NEW", count: 1234567 }]);
  assert.deepEqual(counts, { NEW: 1234567, CONTACTED: 0, MATCHED: 0, CLOSED: 0 });
  assert.equal(statusCardHref("MATCHED"), "/staff?status=MATCHED");
});
test("status dashboard authorizes before querying and propagates query failure", async () => {
  let called = false;
  await assert.rejects(getStatusCounts(async () => { throw new StaffAuthorizationError("FORBIDDEN"); }, async () => { called = true; return []; }), StaffAuthorizationError);
  assert.equal(called, false);
  await assert.rejects(getStatusCounts(staff, async () => { throw new Error("db failed"); }), /db failed/);
});
