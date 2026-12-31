import { assignmentBody, databaseUuid } from "./assignment-validation.ts";
import { AssignmentRuleError, type AssignmentInput } from "./assign-provider.ts";
import { StaffAuthorizationError, type StaffProfile } from "./staff-authorization.ts";
import { isSameOriginMutation, readJsonBody } from "./request-security.ts";

const headers = { "Cache-Control": "private, no-store" };

function failure(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function providerAssignmentResponse(
  request: Request,
  requestId: string,
  getStaff: () => Promise<StaffProfile>,
  createAssignment: (input: AssignmentInput) => Promise<{ id: string; providerId: string; assignedAt: Date }>,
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
    const parsed = assignmentBody.safeParse(body.value);
    if (!parsed.success) {
      return failure(400, "VALIDATION_ERROR", "Provide only a valid providerId.");
    }
    const assignment = await createAssignment({
      requestId,
      providerId: parsed.data.providerId,
      staffId: staff.id,
    });
    return Response.json({
      assignment: {
        id: assignment.id,
        providerId: assignment.providerId,
        assignedAt: assignment.assignedAt.toISOString(),
      },
    }, { status: 201, headers });
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      return failure(error.status, error.code, error.message);
    }
    if (error instanceof AssignmentRuleError) {
      return failure(error.status, error.code, error.message);
    }
    console.error("Provider assignment failed");
    return failure(500, "SERVER_ERROR", "Unable to assign provider.");
  }
}
