import type { Prisma } from "../generated/prisma/client.ts";
import type { StaffProfile } from "./staff-authorization.ts";
import type { DuplicateSummary } from "./recent-duplicates.ts";

// PostgreSQL UUIDs are the Request primary keys. Validate before Prisma sees the value.
export function isRequestId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export const requestDetailSelect = {
  id: true,
  name: true,
  phone: true,
  serviceType: true,
  city: true,
  area: true,
  preferredDate: true,
  language: true,
  notes: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  statusEvents: {
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      createdAt: true,
      changedBy: { select: { email: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
  assignments: {
    select: {
      id: true,
      assignedAt: true,
      assignedBy: { select: { email: true } },
      provider: {
        select: {
          id: true,
          name: true,
          phone: true,
          serviceType: true,
          city: true,
          area: true,
          language: true,
          isActive: true,
        },
      },
    },
    orderBy: [{ assignedAt: "asc" }, { id: "asc" }],
  },
} as const satisfies Prisma.RequestSelect;

export type RequestDetailRecord = Prisma.RequestGetPayload<{ select: typeof requestDetailSelect }>;

export function serializeRequestDetail(row: RequestDetailRecord) {
  const assignments = row.assignments.map((assignment) => ({
    ...assignment,
    assignedAt: assignment.assignedAt.toISOString(),
  }));
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    serviceType: row.serviceType,
    city: row.city,
    area: row.area,
    preferredDate: row.preferredDate.toISOString().slice(0, 10),
    language: row.language,
    notes: row.notes,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    statusEvents: row.statusEvents.map((event) => ({
      ...event,
      createdAt: event.createdAt.toISOString(),
    })),
    assignments,
    currentAssignment: assignments.at(-1) ?? null,
  };
}

export type StaffRequestDetail = ReturnType<typeof serializeRequestDetail> & { duplicates?: DuplicateSummary };
export type DetailResult =
  | { kind: "ok"; detail: StaffRequestDetail }
  | { kind: "invalid" }
  | { kind: "not-found" };

export async function getProtectedRequestDetail(
  id: string,
  getStaff: () => Promise<StaffProfile>,
  findRequest: (id: string) => Promise<RequestDetailRecord | null>,
  findDuplicates?: (source: RequestDetailRecord) => Promise<DuplicateSummary>,
): Promise<DetailResult> {
  await getStaff();
  if (!isRequestId(id)) return { kind: "invalid" };
  const row = await findRequest(id);
  return row ? { kind: "ok", detail: { ...serializeRequestDetail(row), ...(findDuplicates ? { duplicates: await findDuplicates(row) } : {}) } } : { kind: "not-found" };
}

