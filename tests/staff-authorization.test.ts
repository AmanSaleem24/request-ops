import assert from "node:assert/strict";
import test from "node:test";
import {
  authorizeStaff,
  StaffAuthorizationError,
} from "../lib/staff-authorization.ts";
import { isProtectedStaffPage } from "../lib/staff-routes.ts";

test("no Clerk session is unauthenticated and never queries Staff", async () => {
  let queries = 0;
  await assert.rejects(
    authorizeStaff(null, async () => {
      queries += 1;
      return null;
    }),
    (error: unknown) =>
      error instanceof StaffAuthorizationError && error.status === 401,
  );
  assert.equal(queries, 0);
});

test("a signed-in Clerk user without an approved Staff row is forbidden", async () => {
  await assert.rejects(
    authorizeStaff("user_unapproved", async () => null),
    (error: unknown) =>
      error instanceof StaffAuthorizationError && error.status === 403,
  );
});

test("an active Staff row linked to the verified Clerk user is allowed", async () => {
  const profile = await authorizeStaff("user_approved", async (userId) => {
    assert.equal(userId, "user_approved");
    return {
      id: "staff-internal-id",
      email: "staff@example.invalid",
      isActive: true,
    };
  });
  assert.deepEqual(profile, {
    id: "staff-internal-id",
    email: "staff@example.invalid",
  });
});

test("a disabled Staff row is forbidden", async () => {
  await assert.rejects(
    authorizeStaff("user_disabled", async () => ({
      id: "staff-internal-id",
      email: "staff@example.invalid",
      isActive: false,
    })),
    (error: unknown) =>
      error instanceof StaffAuthorizationError && error.status === 403,
  );
});

test("proxy path checks keep public requests and staff sign-in public", () => {
  assert.equal(isProtectedStaffPage("/request"), false);
  assert.equal(isProtectedStaffPage("/api/requests"), false);
  assert.equal(isProtectedStaffPage("/staff/sign-in"), false);
  assert.equal(isProtectedStaffPage("/staff"), true);
  assert.equal(isProtectedStaffPage("/staff/dashboard"), true);
});
