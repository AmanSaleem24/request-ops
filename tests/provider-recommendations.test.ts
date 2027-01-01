import assert from "node:assert/strict";
import test from "node:test";
import { getProtectedEligibleProviders, recommendationReason } from "../lib/eligible-providers.ts";

test("recommendations put area before city, then language, then stable name and ID", async () => {
  const options = [
    { id: "z", name: "Zed", city: "Pune", area: "Baner", language: "HINDI" },
    { id: "b", name: "Able", city: "Mumbai", area: "Andheri", language: "ENGLISH" },
    { id: "c", name: "Able", city: "Mumbai", area: "Andheri", language: "HINDI" },
    { id: "a", name: "Able", city: "Mumbai", area: "Andheri", language: "HINDI" },
    { id: "d", name: "City", city: "Mumbai", area: "Bandra", language: "HINDI" },
  ];
  const result = await getProtectedEligibleProviders({ serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", language: "HINDI" }, async () => ({ id: "staff", email: "staff@example.invalid" }), async () => options);
  assert.deepEqual(result.map((row) => row.id), ["a", "c", "b", "d", "z"]);
  assert.equal(recommendationReason(result[0], { city: "Mumbai", area: "Andheri", language: "HINDI" }), "Same area · Preferred language");
  assert.equal(recommendationReason(result[2], { city: "Mumbai", area: "Andheri", language: "HINDI" }), "Same area");
  const noPreference = await getProtectedEligibleProviders({ serviceType: "PLUMBING", city: "Mumbai", area: "Andheri" }, async () => ({ id: "staff", email: "staff@example.invalid" }), async () => options);
  assert.deepEqual(noPreference.map((row) => row.id).slice(0, 3), ["a", "b", "c"]);
});
