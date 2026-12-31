import assert from "node:assert/strict";
import test from "node:test";
import { preferFreshDetail } from "../lib/prefer-fresh-detail.ts";

function detail(status: string, events: number, assignments: number, updatedAt: string) {
  return {
    id: "request-id",
    status,
    updatedAt,
    statusEvents: Array(events).fill(null),
    assignments: Array(assignments).fill(null),
  };
}

test("confirmed CLOSED detail wins over an older router refresh payload", () => {
  const matched = detail("MATCHED", 3, 1, "2026-12-31T10:00:00.000Z");
  const closed = detail("CLOSED", 4, 1, "2026-12-31T10:01:00.000Z");
  assert.equal(preferFreshDetail(closed, matched), closed);
  assert.equal(preferFreshDetail(matched, closed), closed);
});

test("all successful transitions accept newer audit history", () => {
  for (const [before, after] of [["NEW", "CONTACTED"], ["CONTACTED", "MATCHED"], ["MATCHED", "CLOSED"]]) {
    const old = detail(before, 2, 1, "2026-12-31T10:00:00.000Z");
    const fresh = detail(after, 3, 1, "2026-12-31T10:00:01.000Z");
    assert.equal(preferFreshDetail(old, fresh), fresh);
    assert.equal(preferFreshDetail(fresh, old), fresh);
  }
});

test("an assignment refresh keeps newer provider history and status", () => {
  const before = detail("CONTACTED", 2, 0, "2026-12-31T10:00:00.000Z");
  const after = detail("CONTACTED", 2, 1, "2026-12-31T10:00:00.000Z");
  assert.equal(preferFreshDetail(before, after), after);
  assert.equal(preferFreshDetail(after, before), after);
});

test("a confirmed status does not revert when equal-version server props arrive", () => {
  const old = detail("MATCHED", 3, 1, "2026-12-31T10:00:00.000Z");
  const confirmed = detail("CLOSED", 3, 1, "2026-12-31T10:00:00.000Z");
  assert.equal(preferFreshDetail(confirmed, old), confirmed);
});
