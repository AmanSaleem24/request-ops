import { requireStaff } from "@/lib/require-staff";
import { exportRequestBatch } from "@/lib/export-request-batch";
import { staffCsvExportResponse } from "@/lib/staff-csv-export";

export async function GET(request: Request): Promise<Response> {
  return staffCsvExportResponse(request, requireStaff, exportRequestBatch);
}
