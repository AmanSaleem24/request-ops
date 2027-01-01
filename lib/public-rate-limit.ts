import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export type RateLimitPolicy = { limit: number; windowSeconds: number; trustedHeader?: string; hashSecret?: string };
export type RateLimitDecision = { allowed: boolean; retryAfter: number };

function boundedInt(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (!/^[1-9]\d*$/.test(value)) throw new Error("Invalid rate-limit configuration");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > max) throw new Error("Invalid rate-limit configuration");
  return parsed;
}

export function rateLimitPolicy(env: Record<string, string | undefined> = process.env): RateLimitPolicy {
  const trustedHeader = env.RATE_LIMIT_TRUSTED_IP_HEADER?.toLowerCase();
  if (trustedHeader && !["x-real-ip", "x-vercel-forwarded-for"].includes(trustedHeader)) throw new Error("Invalid trusted IP header");
  if (trustedHeader && !env.RATE_LIMIT_HASH_SECRET) throw new Error("RATE_LIMIT_HASH_SECRET is required with a trusted IP header");
  return {
    limit: boundedInt(env.RATE_LIMIT_MAX, 5, 1000),
    windowSeconds: boundedInt(env.RATE_LIMIT_WINDOW_SECONDS, 600, 86400),
    trustedHeader,
    hashSecret: env.RATE_LIMIT_HASH_SECRET,
  };
}

export function clientRateLimitKey(request: Request, policy: RateLimitPolicy): string {
  if (!policy.trustedHeader) return "global";
  const raw = request.headers.get(policy.trustedHeader);
  // The configured ingress must overwrite this header. Reject missing or ambiguous data.
  if (!raw || raw.includes(",") || isIP(raw.trim()) === 0) throw new Error("Trusted client IP unavailable");
  if (!policy.hashSecret) throw new Error("Rate-limit hash secret missing");
  return createHmac("sha256", policy.hashSecret).update(raw.trim()).digest("hex");
}

export async function checkPublicRateLimit(
  request: Request,
  consume: (key: string, windowSeconds: number) => Promise<{ count: number; retryAfter: number }>,
  policy = rateLimitPolicy(),
): Promise<RateLimitDecision> {
  const key = clientRateLimitKey(request, policy);
  const result = await consume(key, policy.windowSeconds);
  return { allowed: result.count <= policy.limit, retryAfter: Math.max(1, Math.ceil(result.retryAfter)) };
}
