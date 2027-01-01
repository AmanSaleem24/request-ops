import "server-only";
import { prisma } from "@/lib/prisma";

export async function consumeRateLimit(key: string, windowSeconds: number) {
  const rows = await prisma.$queryRaw<Array<{ count: number; retryAfter: number }>>`
    INSERT INTO "RateLimitBucket" ("key", "window", "count")
    VALUES (${key}, floor(extract(epoch from now()) / ${windowSeconds})::bigint, 1)
    ON CONFLICT ("key", "window") DO UPDATE SET "count" = "RateLimitBucket"."count" + 1
    RETURNING "count", (("window" + 1) * ${windowSeconds} - extract(epoch from now()))::double precision AS "retryAfter"
  `;
  if (!rows[0]) throw new Error("Rate limit store unavailable");
  return rows[0];
}
