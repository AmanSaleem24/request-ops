import type { StaffProfile } from "./staff-authorization.ts";
import { StaffAuthorizationError } from "./staff-authorization.ts";
import { parseStaffRequestQuery, staffRequestWhere, type StaffRequestQuery } from "./staff-request-query.ts";
import type { Prisma } from "../generated/prisma/client.ts";

export const csvHeaders = ["Request ID", "Customer name", "Phone", "Service type", "City", "Area", "Preferred date", "Preferred language", "Status", "Current provider", "Created at", "Updated at"];
export type CsvRow = { id: string; name: string; phone: string; serviceType: string; city: string; area: string; preferredDate: Date; language: string; status: string; assignments: Array<{ provider: { name: string } }>; createdAt: Date; updatedAt: Date };
export type CsvCursor = { createdAt: Date; id: string };

export function csvCell(value: string | null | undefined): string {
  let safe = value ?? "";
  if (/^[\s\uFEFF]*[=+\-@]/u.test(safe)) safe = `'${safe}`;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function csvLine(row: CsvRow): string {
  return [row.id, row.name, row.phone, row.serviceType, row.city, row.area,
    row.preferredDate.toISOString().slice(0, 10), row.language, row.status,
    row.assignments[0]?.provider.name ?? "", row.createdAt.toISOString(), row.updatedAt.toISOString()]
    .map(csvCell).join(",") + "\r\n";
}

export function csvExportHref(query: StaffRequestQuery): string {
  const params = new URLSearchParams();
  for (const key of ["status", "serviceType", "city", "area", "search"] as const) {
    if (query[key]) params.set(key, query[key]);
  }
  return `/api/staff/requests/export${params.size ? `?${params}` : ""}`;
}

export function exportWhere(query: StaffRequestQuery, cursor?: CsvCursor): Prisma.RequestWhereInput {
  const filters = staffRequestWhere(query);
  return cursor ? { AND: [filters, { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }] } : filters;
}

export async function staffCsvExportResponse(
  request: Request,
  getStaff: () => Promise<StaffProfile>,
  batch: (query: StaffRequestQuery, cursor?: CsvCursor) => Promise<CsvRow[]>,
): Promise<Response> {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    await getStaff();
    const url = new URL(request.url);
    const values: Record<string, unknown> = {};
    for (const key of url.searchParams.keys()) {
      const matches = url.searchParams.getAll(key);
      values[key] = matches.length > 1 ? matches : matches[0];
    }
    const parsed = parseStaffRequestQuery(values);
    if (!parsed.success || url.searchParams.has("page")) return Response.json({ error: { code: "INVALID_FILTERS", message: "Choose valid export filters." } }, { status: 400, headers });
    const query = parsed.data;
    // Fetch before opening the stream so an initial database failure is a JSON 500.
    let first = await batch(query);
    const encoder = new TextEncoder();
    const output = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(csvHeaders.map(csvCell).join(",") + "\r\n")); },
      async pull(controller) {
        try {
          if (first.length === 0) { controller.close(); return; }
          const rows = first;
          const last = rows.at(-1)!;
          first = [];
          controller.enqueue(encoder.encode(rows.map(csvLine).join("")));
          if (rows.length < 200) { controller.close(); return; }
          first = await batch(query, { createdAt: last.createdAt, id: last.id });
        } catch (error) { controller.error(error); }
      },
    });
    return new Response(output, { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="servops-requests.csv"' } });
  } catch (error) {
    if (error instanceof StaffAuthorizationError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
    console.error("Staff CSV export failed");
    return Response.json({ error: { code: "SERVER_ERROR", message: "Unable to export requests." } }, { status: 500, headers });
  }
}
