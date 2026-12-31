import {
  StaffAuthorizationError,
  type StaffProfile,
} from "./staff-authorization.ts";
import {
  parseStaffRequestQuery,
  type StaffRequestQuery,
} from "./staff-request-query.ts";
import type { StaffRequestPage } from "./list-staff-requests.ts";

const noStoreHeaders = { "Cache-Control": "private, no-store" };

export async function staffRequestsResponse(
  request: Request,
  getStaff: () => Promise<StaffProfile>,
  listRequests: (query: StaffRequestQuery) => Promise<StaffRequestPage>,
): Promise<Response> {
  try {
    await getStaff();

    const url = new URL(request.url);
    const values: Record<string, unknown> = {};
    for (const key of ["page", "status", "serviceType", "city", "area", "search"]) {
      const matches = url.searchParams.getAll(key);
      values[key] = matches.length > 1 ? matches : matches[0];
    }
    for (const key of url.searchParams.keys()) {
      if (!(key in values)) values[key] = url.searchParams.get(key);
    }
    const query = parseStaffRequestQuery(values);
    if (!query.success) {
      return Response.json(
        { error: { code: query.code, message: query.message } },
        { status: 400, headers: noStoreHeaders },
      );
    }

    return Response.json(await listRequests(query.data), { headers: noStoreHeaders });
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status, headers: noStoreHeaders },
      );
    }

    console.error("Staff request list failed");
    return Response.json(
      { error: { code: "SERVER_ERROR", message: "Unable to load requests." } },
      { status: 500, headers: noStoreHeaders },
    );
  }
}
