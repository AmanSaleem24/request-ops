import { z } from "zod";
import { RequestStatus } from "../generated/prisma/enums.ts";
import { databaseUuid } from "./assignment-validation.ts";
import { StaffAuthorizationError, type StaffProfile } from "./staff-authorization.ts";
import { StatusTransitionError } from "./status-transition.ts";
import type { StatusTransitionInput } from "./transition-request-status.ts";
import { isSameOriginMutation, readJsonBody } from "./request-security.ts";

const statusBody = z.strictObject({ status: z.enum(RequestStatus) });
const headers = { "Cache-Control": "private, no-store" };

function failure(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}

type ChangeStatus = (input: StatusTransitionInput) => Promise<{
  requestId: string;
  previousStatus: RequestStatus;
  status: RequestStatus;
  updatedAt: Date;
  statusEventId: string;
  changedAt: Date;
}>;

export async function requestStatusResponse(
  request: Request,
  requestId: string,
  getStaff: () => Promise<StaffProfile>,
  changeStatus: ChangeStatus,
): Promise<Response> {
  try {
    const staff = await getStaff();
    if (!isSameOriginMutation(request)) {
      return failure(403, "INVALID_ORIGIN", "Submit this action from the staff console.");
    }
    if (!databaseUuid.safeParse(requestId).success) {
      return failure(400, "INVALID_ID", "Invalid request ID.");
    }
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return failure(400, "INVALID_JSON", "Send a JSON request body.");
    }
    const body = await readJsonBody(request, 1_024);
    if (!body.ok && body.code === "BODY_TOO_LARGE") {
      return failure(413, "BODY_TOO_LARGE", "Request body is too large.");
    }
    if (!body.ok) {
      return failure(400, "INVALID_JSON", "The request body must be valid JSON.");
    }
    const parsed = statusBody.safeParse(body.value);
    if (!parsed.success) {
      return failure(400, "VALIDATION_ERROR", "Provide only a valid request status.");
    }
    const result = await changeStatus({ requestId, status: parsed.data.status, staffId: staff.id });
    return Response.json({
      requestId: result.requestId,
      previousStatus: result.previousStatus,
      status: result.status,
      updatedAt: result.updatedAt.toISOString(),
      statusEventId: result.statusEventId,
      changedAt: result.changedAt.toISOString(),
    }, { status: 200, headers });
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      return failure(error.status, error.code, error.message);
    }
    if (error instanceof StatusTransitionError) {
      return failure(error.status, error.code, error.message);
    }
    console.error("Staff status transition failed");
    return failure(500, "SERVER_ERROR", "Unable to change request status.");
  }
}
