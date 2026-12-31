import assert from "node:assert/strict";
import test from "node:test";
import { isSameOriginMutation, readJsonBody } from "../lib/request-security.ts";

const url = "https://ops.example.invalid/api/staff/requests/id/status";

test("staff mutations require a same-origin browser source", () => {
  for (const headers of [
    { origin: "https://ops.example.invalid" },
    { referer: "https://ops.example.invalid/staff/requests/id" },
  ] as Record<string, string>[]) assert.equal(isSameOriginMutation(new Request(url, { headers })), true);
  for (const headers of [
    {}, { origin: "https://attacker.example.invalid" },
    { origin: "null" }, { referer: "not-a-url" },
  ] as Record<string, string>[]) assert.equal(isSameOriginMutation(new Request(url, { headers })), false);
});

test("JSON reader enforces actual bytes even when declared length is false", async () => {
  const tooLarge = new Request(url, {
    method: "POST", headers: { "content-length": "1" }, body: JSON.stringify({ note: "x".repeat(100) }),
  });
  assert.deepEqual(await readJsonBody(tooLarge, 20), { ok: false, code: "BODY_TOO_LARGE" });
  const valid = new Request(url, { method: "POST", body: '{"status":"NEW"}' });
  assert.deepEqual(await readJsonBody(valid, 100), { ok: true, value: { status: "NEW" } });
  const invalid = new Request(url, { method: "POST", body: "{" });
  assert.deepEqual(await readJsonBody(invalid, 100), { ok: false, code: "INVALID_JSON" });
});
