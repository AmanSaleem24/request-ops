import { listStaffRequests } from "@/lib/list-staff-requests";
import { requireStaff } from "@/lib/require-staff";
import { staffRequestsResponse } from "@/lib/staff-requests-response";

export async function GET(request: Request): Promise<Response> {
  return staffRequestsResponse(request, requireStaff, listStaffRequests);
}
