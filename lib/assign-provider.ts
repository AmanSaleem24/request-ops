import type { Prisma } from "../generated/prisma/client.ts";

export type AssignmentInput = {
  requestId: string;
  providerId: string;
  staffId: string;
};

export class AssignmentRuleError extends Error {
  readonly code: "REQUEST_NOT_FOUND" | "PROVIDER_NOT_FOUND" | "REQUEST_CLOSED" |
    "PROVIDER_INACTIVE" | "SERVICE_MISMATCH" | "ALREADY_ASSIGNED";

  constructor(
    code: "REQUEST_NOT_FOUND" | "PROVIDER_NOT_FOUND" | "REQUEST_CLOSED" |
      "PROVIDER_INACTIVE" | "SERVICE_MISMATCH" | "ALREADY_ASSIGNED",
    message: string,
  ) {
    super(message);
    this.name = "AssignmentRuleError";
    this.code = code;
  }

  get status(): 404 | 409 {
    return this.code.endsWith("NOT_FOUND") ? 404 : 409;
  }
}

// Called inside an interactive Prisma transaction. The row locks serialize
// assignments with each other and with ordinary UPDATEs of Request.status.
export async function assignProviderInTransaction(
  tx: Prisma.TransactionClient,
  { requestId, providerId, staffId }: AssignmentInput,
) {
  const requests = await tx.$queryRaw<Array<{ status: string; serviceType: string }>>`
    SELECT "status", "serviceType" FROM "Request"
    WHERE "id" = ${requestId}::uuid FOR UPDATE
  `;
  const request = requests[0];
  if (!request) throw new AssignmentRuleError("REQUEST_NOT_FOUND", "Request not found.");
  if (request.status === "CLOSED") {
    throw new AssignmentRuleError("REQUEST_CLOSED", "Closed requests cannot receive assignments.");
  }

  const providers = await tx.$queryRaw<Array<{ isActive: boolean; serviceType: string }>>`
    SELECT "isActive", "serviceType" FROM "Provider"
    WHERE "id" = ${providerId}::uuid FOR SHARE
  `;
  const provider = providers[0];
  if (!provider) throw new AssignmentRuleError("PROVIDER_NOT_FOUND", "Provider not found.");
  if (!provider.isActive) {
    throw new AssignmentRuleError("PROVIDER_INACTIVE", "Provider is inactive.");
  }
  if (provider.serviceType !== request.serviceType) {
    throw new AssignmentRuleError("SERVICE_MISMATCH", "Provider service does not match this request.");
  }

  const latest = await tx.assignment.findFirst({
    where: { requestId },
    orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
    select: { providerId: true },
  });
  if (latest?.providerId === providerId) {
    throw new AssignmentRuleError("ALREADY_ASSIGNED", "This provider is already assigned.");
  }

  // now() is fixed at transaction start in PostgreSQL. A transaction may wait
  // on the request lock, so use wall-clock time after the lock and ensure it
  // exceeds the previous assignment even when timestamps share a millisecond.
  const [clock] = await tx.$queryRaw<Array<{ assignedAt: Date }>>`
    SELECT GREATEST(
      (clock_timestamp() AT TIME ZONE 'UTC')::timestamp(3),
      COALESCE(
        (SELECT MAX("assignedAt") + interval '1 millisecond'
         FROM "Assignment" WHERE "requestId" = ${requestId}::uuid),
        '-infinity'::timestamp
      )
    ) AS "assignedAt"
  `;

  return tx.assignment.create({
    data: { requestId, providerId, assignedById: staffId, assignedAt: clock.assignedAt },
    select: { id: true, providerId: true, assignedAt: true },
  });
}
