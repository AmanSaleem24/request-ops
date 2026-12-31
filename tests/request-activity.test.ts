import assert from "node:assert/strict";
import test from "node:test";
import { alternativeProviders, type ProviderOption } from "../lib/eligible-providers.ts";
import { buildRequestActivity } from "../lib/request-activity.ts";
import type { StaffRequestDetail } from "../lib/staff-request-detail.ts";

type Status = StaffRequestDetail["statusEvents"][number];
type Assignment = StaffRequestDetail["assignments"][number];

function status(id: string, createdAt: string, fromStatus: Status["fromStatus"], toStatus: Status["toStatus"], actor: string | null): Status {
  return { id, createdAt, fromStatus, toStatus, changedBy: actor ? { email: actor } : null };
}

function assignment(id: string, assignedAt: string, providerName: string): Assignment {
  return {
    id,
    assignedAt,
    assignedBy: { email: "ops@example.invalid" },
    provider: {
      id: `provider-${id}`,
      name: providerName,
      phone: "9000000000",
      serviceType: "PLUMBING",
      city: "Mumbai",
      area: "Andheri",
      language: "HINDI",
      isActive: true,
    },
  };
}

test("activity merges persisted status and assignment records newest first", () => {
  const activity = buildRequestActivity({
    statusEvents: [
      status("s1", "2026-12-31T08:00:00.000Z", null, "NEW", null),
      status("s2", "2026-12-31T10:00:00.000Z", "NEW", "CONTACTED", "ops@example.invalid"),
    ],
    assignments: [
      assignment("a1", "2026-12-31T09:00:00.000Z", "First"),
      assignment("a2", "2026-12-31T11:00:00.000Z", "Second"),
    ],
  });
  assert.deepEqual(activity.map((event) => `${event.kind}:${event.id}`), [
    "assignment:a2", "status:s2", "assignment:a1", "status:s1",
  ]);
  assert.deepEqual(activity.filter((event) => event.kind === "assignment").map((event) => event.action), ["reassigned", "assigned"]);
  const creation = activity.at(-1);
  assert.equal(creation?.kind, "status");
  if (creation?.kind === "status") {
    assert.equal(creation.isCreation, true);
    assert.equal(creation.actorEmail, null);
  }
});

test("equal timestamps use event kind then ID as deterministic tie-breakers", () => {
  const time = "2026-12-31T10:00:00.000Z";
  const activity = buildRequestActivity({
    statusEvents: [status("s2", time, "NEW", "CONTACTED", null), status("s1", time, null, "NEW", null)],
    assignments: [assignment("a2", time, "Second"), assignment("a1", time, "First")],
  });
  assert.deepEqual(activity.map((event) => `${event.kind}:${event.id}`), [
    "assignment:a2", "assignment:a1", "status:s2", "status:s1",
  ]);
  assert.equal(activity.find((event) => event.id === "a1")?.kind, "assignment");
  const first = activity.find((event) => event.id === "a1");
  const second = activity.find((event) => event.id === "a2");
  if (first?.kind === "assignment" && second?.kind === "assignment") {
    assert.equal(first.action, "assigned");
    assert.equal(second.action, "reassigned");
  }
});

test("null actors are retained and later null-from-status events are not invented creation events", () => {
  const activity = buildRequestActivity({
    statusEvents: [
      status("s1", "2026-12-31T08:00:00.000Z", null, "NEW", null),
      status("s2", "2026-12-31T09:00:00.000Z", null, "CONTACTED", null),
    ],
    assignments: [],
  });
  assert.ok(activity.every((event) => event.actorEmail === null));
  const later = activity.find((event) => event.id === "s2");
  assert.equal(later?.kind, "status");
  if (later?.kind === "status") assert.equal(later.isCreation, false);
});

test("empty histories produce no activity and no alternative provider is handled", () => {
  assert.deepEqual(buildRequestActivity({ statusEvents: [], assignments: [] }), []);
  const providers: ProviderOption[] = [{ id: "one", name: "One", city: "Mumbai", area: "Andheri", language: "HINDI" }];
  assert.deepEqual(alternativeProviders(providers, "one"), []);
  assert.deepEqual(alternativeProviders([], null), []);
  assert.deepEqual(alternativeProviders(providers, null), providers);
});
