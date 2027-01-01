import assert from "node:assert/strict";
import test from "node:test";
import { checkPublicRateLimit, clientRateLimitKey, rateLimitPolicy } from "../lib/public-rate-limit.ts";
import { handlePublicRequest } from "../lib/public-request-handler.ts";
import { todayInIndia } from "../lib/request-validation.ts";

const policy = { limit: 5, windowSeconds: 600, trustedHeader: "x-real-ip", hashSecret: "test-secret" };
const request = (ip: string) => new Request("http://localhost/api/requests", { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip }, body: JSON.stringify({ name: "Asha", phone: "9876543210", serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", preferredDate: todayInIndia(), language: "HINDI" }) });

test("rate limiter counts independent clients atomically and expires a window", async () => {
  let now = 0;
  const buckets = new Map<string, number>();
  const consume = async (key: string, seconds: number) => {
    const slot = Math.floor(now / seconds);
    const bucket = `${key}:${slot}`;
    const count = (buckets.get(bucket) ?? 0) + 1;
    buckets.set(bucket, count);
    return { count, retryAfter: (slot + 1) * seconds - now };
  };
  const first = request("203.0.113.1");
  const results = await Promise.all(Array.from({ length: 8 }, () => checkPublicRateLimit(first, consume, policy)));
  assert.equal(results.filter((result) => result.allowed).length, 5);
  assert.equal((await checkPublicRateLimit(request("203.0.113.2"), consume, policy)).allowed, true);
  now = 601;
  assert.equal((await checkPublicRateLimit(first, consume, policy)).allowed, true);
  assert.notEqual(clientRateLimitKey(first, policy), "203.0.113.1");
});

test("rate limited response has Retry-After and does not write", async () => {
  let writes = 0;
  const response = await handlePublicRequest(request("203.0.113.1"), async () => { writes++; return "id"; }, async () => ({ allowed: false, retryAfter: 45 }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "45");
  assert.equal((await response.json()).error.code, "RATE_LIMITED");
  assert.equal(writes, 0);
});

test("rate limit failures fail closed and invalid trusted metadata is rejected", async (context) => {
  context.mock.method(console, "error", () => {});
  assert.throws(() => rateLimitPolicy({ RATE_LIMIT_TRUSTED_IP_HEADER: "x-forwarded-for" }), /Invalid/);
  assert.throws(() => clientRateLimitKey(request("bad"), policy), /unavailable/);
  let writes = 0;
  const response = await handlePublicRequest(request("203.0.113.1"), async () => { writes++; return "id"; }, async () => { throw new Error("store failed"); });
  assert.equal(response.status, 503);
  assert.equal(writes, 0);
});
