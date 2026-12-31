import { StaffAuthorizationError, type StaffProfile } from "./staff-authorization.ts";
import {
  getProtectedRequestDetail,
  type RequestDetailRecord,
} from "./staff-request-detail.ts";

const headers = { "Cache-Control": "private, no-store" };

export async function staffRequestDetailResponse(
  id: string,
  getStaff: () => Promise<StaffProfile>,
  findRequest: (id: string) => Promise<RequestDetailRecord | null>,
): Promise<Response> {
  try {
    const result = await getProtectedRequestDetail(id, getStaff, findRequest);
    if (result.kind === "ok") return Response.json(result.detail, { headers });
    const invalid = result.kind === "invalid";
    return Response.json(
      { error: { code: invalid ? "INVALID_ID" : "NOT_FOUND", message: invalid ? "Invalid request ID." : "Request not found." } },
      { status: invalid ? 400 : 404, headers },
    );
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers },
      );
    }
    console.error("Staff request detail failed", error);
    return Response.json(
      { error: { code: "SERVER_ERROR", message: "Unable to load request." } },
      { status: 500, headers },
    );
  }
}
