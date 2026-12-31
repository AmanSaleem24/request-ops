import type { StaffRequestDetail } from "./staff-request-detail.ts";

type StatusActivity = {
  kind: "status";
  id: string;
  occurredAt: string;
  actorEmail: string | null;
  fromStatus: string | null;
  toStatus: string;
  isCreation: boolean;
};

type AssignmentActivity = {
  kind: "assignment";
  id: string;
  occurredAt: string;
  actorEmail: string;
  action: "assigned" | "reassigned";
  providerName: string;
  serviceType: string;
  city: string;
  area: string;
  language: string;
};

export type RequestActivity = StatusActivity | AssignmentActivity;

type History = Pick<StaffRequestDetail, "statusEvents" | "assignments">;

export function buildRequestActivity({ statusEvents, assignments }: History): RequestActivity[] {
  const orderedStatuses = [...statusEvents].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  const statuses: StatusActivity[] = orderedStatuses.map((event, index) => ({
    kind: "status",
    id: event.id,
    occurredAt: event.createdAt,
    actorEmail: event.changedBy?.email ?? null,
    fromStatus: event.fromStatus,
    toStatus: event.toStatus,
    isCreation: index === 0 && event.fromStatus === null &&
      event.toStatus === "NEW" && event.changedBy === null,
  }));

  const orderedAssignments = [...assignments].sort((a, b) =>
    a.assignedAt.localeCompare(b.assignedAt) || a.id.localeCompare(b.id),
  );
  const assignmentActivity: AssignmentActivity[] = orderedAssignments.map((assignment, index) => ({
    kind: "assignment",
    id: assignment.id,
    occurredAt: assignment.assignedAt,
    actorEmail: assignment.assignedBy.email,
    action: index === 0 ? "assigned" : "reassigned",
    providerName: assignment.provider.name,
    serviceType: assignment.provider.serviceType,
    city: assignment.provider.city,
    area: assignment.provider.area,
    language: assignment.provider.language,
  }));

  return [...statuses, ...assignmentActivity].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt) ||
    a.kind.localeCompare(b.kind) ||
    b.id.localeCompare(a.id),
  );
}
