import type { Prisma } from "../generated/prisma/client.ts";

// Each mutation holds the Request row lock before calling this. Select a DB
// timestamp greater than either audit stream, including same-millisecond writes.
export async function nextActivityTimestamp(tx: Prisma.TransactionClient, requestId: string): Promise<Date> {
  const [row] = await tx.$queryRaw<Array<{ occurredAt: Date }>>`
    SELECT GREATEST(
      (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3),
      COALESCE(
        (SELECT MAX("assignedAt") + interval '1 millisecond'
         FROM "Assignment" WHERE "requestId" = ${requestId}::uuid),
        '-infinity'::timestamp
      ),
      COALESCE(
        (SELECT MAX("createdAt") + interval '1 millisecond'
         FROM "StatusEvent" WHERE "requestId" = ${requestId}::uuid),
        '-infinity'::timestamp
      )
    ) AS "occurredAt"
  `;
  return row.occurredAt;
}
