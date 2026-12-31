import { changeRequestStatus } from "@/lib/change-request-status";
import { requireStaff } from "@/lib/require-staff";
import { requestStatusResponse } from "@/lib/request-status-response";

export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/staff/requests/[id]/status">,
): Promise<Response> {
  const { id } = await params;
  return requestStatusResponse(request, id, requireStaff, changeRequestStatus);
}
