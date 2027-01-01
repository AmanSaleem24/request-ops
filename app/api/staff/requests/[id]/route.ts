import { findStaffRequest } from "@/lib/find-staff-request";
import { requireStaff } from "@/lib/require-staff";
import { staffRequestDetailResponse } from "@/lib/staff-request-detail-response";
import { findRecentDuplicates } from "@/lib/find-recent-duplicates";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/staff/requests/[id]">,
): Promise<Response> {
  const { id } = await params;
  return staffRequestDetailResponse(id, requireStaff, findStaffRequest, findRecentDuplicates);
}
