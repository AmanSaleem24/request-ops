import { RequestStatus } from "../generated/prisma/enums.ts";

export const nextRequestStatus: Record<RequestStatus, RequestStatus | null> = {
  NEW: RequestStatus.CONTACTED,
  CONTACTED: RequestStatus.MATCHED,
  MATCHED: RequestStatus.CLOSED,
  CLOSED: null,
};

export class StatusTransitionError extends Error {
  readonly code: "REQUEST_NOT_FOUND" | "INVALID_TRANSITION" | "PROVIDER_REQUIRED";

  constructor(code: "REQUEST_NOT_FOUND" | "INVALID_TRANSITION" | "PROVIDER_REQUIRED", message: string) {
    super(message);
    this.name = "StatusTransitionError";
    this.code = code;
  }

  get status(): 404 | 409 {
    return this.code === "REQUEST_NOT_FOUND" ? 404 : 409;
  }
}

export function validateStatusTransition(
  fromStatus: RequestStatus,
  toStatus: RequestStatus,
  hasProviderAssignment: boolean,
): void {
  if (nextRequestStatus[fromStatus] !== toStatus) {
    throw new StatusTransitionError("INVALID_TRANSITION", "Only the next request status is allowed. Refresh and try again.");
  }
  if (toStatus === RequestStatus.MATCHED && !hasProviderAssignment) {
    throw new StatusTransitionError("PROVIDER_REQUIRED", "Assign a provider before marking this request as matched.");
  }
}
