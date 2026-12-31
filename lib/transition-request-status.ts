import type { Prisma } from "../generated/prisma/client.ts";
import { RequestStatus } from "../generated/prisma/enums.ts";
import { nextActivityTimestamp } from "./next-activity-timestamp.ts";
import { StatusTransitionError, validateStatusTransition } from "./status-transition.ts";

export type StatusTransitionInput = {
  requestId: string;
  status: RequestStatus;
  staffId: string;
};

export async function transitionRequestStatusInTransaction(
  tx: Prisma.TransactionClient,
  { requestId, status, staffId }: StatusTransitionInput,
) {
  const requests = await tx.$queryRaw<Array<{ status: RequestStatus }>>`
    SELECT "status" FROM "Request" WHERE "id" = ${requestId}::uuid FOR UPDATE
  `;
  const request = requests[0];
  if (!request) throw new StatusTransitionError("REQUEST_NOT_FOUND", "Request not found.");

  // Use the same newest-assignment ordering as the detail page and assignment engine.
  const assignment = request.status === RequestStatus.CONTACTED && status === RequestStatus.MATCHED
    ? await tx.assignment.findFirst({
      where: { requestId },
      orderBy: [{ assignedAt: "desc" }, { id: "desc" }],
      select: { providerId: true },
    })
    : null;
  validateStatusTransition(request.status, status, Boolean(assignment));

  const updated = await tx.request.update({
    where: { id: requestId },
    data: { status },
    select: { status: true, updatedAt: true },
  });
  const createdAt = await nextActivityTimestamp(tx, requestId);
  const event = await tx.statusEvent.create({
    data: {
      requestId,
      fromStatus: request.status,
      toStatus: status,
      changedById: staffId,
      createdAt,
    },
    select: { id: true, createdAt: true },
  });
  return {
    requestId,
    previousStatus: request.status,
    status: updated.status,
    updatedAt: updated.updatedAt,
    statusEventId: event.id,
    changedAt: event.createdAt,
  };
}
