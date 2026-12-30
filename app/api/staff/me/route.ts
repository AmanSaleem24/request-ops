import { requireStaff } from "@/lib/require-staff";
import { staffMeResponse } from "@/lib/staff-me-response";

export async function GET(): Promise<Response> {
  return staffMeResponse(requireStaff);
}
