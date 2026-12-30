import assert from "node:assert/strict";
import test from "node:test";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";
import { staffMeResponse } from "../lib/staff-me-response.ts";

test("staff API returns a minimal profile and disables caching", async () => {
  const response = await staffMeResponse(async () => ({
    id: "staff-internal-id",
    email: "staff@example.invalid",
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    staff: { id: "staff-internal-id", email: "staff@example.invalid" },
  });
});

test("staff API returns JSON 401 without redirect for no session", async () => {
  const response = await staffMeResponse(async () => {
    throw new StaffAuthorizationError("UNAUTHENTICATED");
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("Location"), null);
  assert.deepEqual(await response.json(), {
    error: { code: "UNAUTHENTICATED", message: "Sign in required." },
  });
});

test("staff API returns JSON 403 for an authenticated non-staff user", async () => {
  const response = await staffMeResponse(async () => {
    throw new StaffAuthorizationError("FORBIDDEN");
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: { code: "FORBIDDEN", message: "Staff access denied." },
  });
});
