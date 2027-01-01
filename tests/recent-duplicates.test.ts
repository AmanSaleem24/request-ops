import assert from "node:assert/strict";
import test from "node:test";
import { duplicateWhere, duplicateWindowHours } from "../lib/recent-duplicates.ts";
import { publicRequestSchema, todayInIndia } from "../lib/request-validation.ts";
import { getProtectedRequestDetail } from "../lib/staff-request-detail.ts";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";

test("duplicate query uses normalized phone, service, time range, and excludes current ID", () => {
  const parsed = publicRequestSchema.parse({ name: "Asha", phone: "+91 98765-43210", serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", preferredDate: todayInIndia(), language: "HINDI" });
  const source = { id: "self", phone: parsed.phone, serviceType: parsed.serviceType, createdAt: new Date("2027-01-01T12:00:00Z") };
  assert.deepEqual(duplicateWhere(source, 24), { id: { not: "self" }, phone: "9876543210", serviceType: "PLUMBING", createdAt: { gte: new Date("2026-12-31T12:00:00Z"), lte: new Date("2027-01-02T12:00:00Z") } });
  assert.equal(duplicateWindowHours({}), 24);
});

test("staff authorization precedes duplicate lookup", async () => {
  let found = false;
  await assert.rejects(getProtectedRequestDetail("20000000-0000-4000-8000-000000000001", async () => { throw new StaffAuthorizationError("FORBIDDEN"); }, async () => { found = true; return null; }, async () => { found = true; return { count: 2, ids: [], windowHours: 24 }; }), StaffAuthorizationError);
  assert.equal(found, false);
});
