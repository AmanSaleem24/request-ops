import { RequestStatus } from "../generated/prisma/enums.ts";
import type { StaffProfile } from "./staff-authorization.ts";

export const dashboardStatuses = Object.values(RequestStatus);

export async function getStatusCounts(
  getStaff: () => Promise<StaffProfile>,
  group: () => Promise<Array<{ status: RequestStatus; count: number }>>,
) {
  await getStaff();
  const rows = await group();
  const counts = Object.fromEntries(dashboardStatuses.map((status) => [status, 0])) as Record<RequestStatus, number>;
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export function statusCardHref(status: RequestStatus) {
  return `/staff?status=${status}`;
}
