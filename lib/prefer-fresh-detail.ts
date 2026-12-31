// router.refresh() may deliver an older server payload after a direct, no-store
// detail read. Status and assignment histories only grow in this application.
type DetailVersion = {
  id: string;
  status: string;
  updatedAt: string;
  statusEvents: readonly unknown[];
  assignments: readonly unknown[];
};

export function preferFreshDetail<T extends DetailVersion>(current: T, incoming: T): T {
  if (current.id !== incoming.id) return incoming;
  if (incoming.statusEvents.length < current.statusEvents.length ||
      incoming.assignments.length < current.assignments.length ||
      incoming.updatedAt < current.updatedAt) return current;
  if (incoming.updatedAt === current.updatedAt &&
      incoming.statusEvents.length === current.statusEvents.length &&
      incoming.assignments.length === current.assignments.length &&
      incoming.status !== current.status) return current;
  return incoming;
}
