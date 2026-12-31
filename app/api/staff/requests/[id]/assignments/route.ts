import { createProviderAssignment } from "@/lib/create-provider-assignment";
import { providerAssignmentResponse } from "@/lib/provider-assignment-response";
import { requireStaff } from "@/lib/require-staff";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/staff/requests/[id]/assignments">,
): Promise<Response> {
  const { id } = await params;
  return providerAssignmentResponse(request, id, requireStaff, createProviderAssignment);
}
