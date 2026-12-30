import assert from "node:assert/strict";
import test from "node:test";
import { Language, ServiceType } from "../generated/prisma/enums.ts";
import {
  publicRequestSchema,
  todayInIndia,
} from "../lib/request-validation.ts";

function validRequest() {
  return {
    name: "Asha Mehta",
    phone: "+91 98765-43210",
    serviceType: ServiceType.PLUMBING,
    city: "Mumbai",
    area: "Andheri West",
    preferredDate: todayInIndia(),
    language: Language.HINDI,
    notes: "Kitchen tap is leaking.",
  };
}

test("accepts valid input and normalizes an Indian phone number", () => {
  const result = publicRequestSchema.safeParse(validRequest());
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.phone, "9876543210");
});

test("uses the India calendar date at the UTC day boundary", () => {
  assert.equal(todayInIndia(new Date("2026-01-01T18:29:59Z")), "2026-01-01");
  assert.equal(todayInIndia(new Date("2026-01-01T18:30:00Z")), "2026-01-02");
});

test("rejects a past or impossible calendar date", () => {
  const yesterday = new Date(`${todayInIndia()}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  assert.equal(
    publicRequestSchema.safeParse({
      ...validRequest(),
      preferredDate: yesterday.toISOString().slice(0, 10),
    }).success,
    false,
  );
  assert.equal(
    publicRequestSchema.safeParse({
      ...validRequest(),
      preferredDate: "2026-02-30",
    }).success,
    false,
  );
});

test("rejects malformed phone numbers, enums, and required fields", () => {
  assert.equal(
    publicRequestSchema.safeParse({ ...validRequest(), phone: "12345" })
      .success,
    false,
  );
  assert.equal(
    publicRequestSchema.safeParse({
      ...validRequest(),
      serviceType: "PAINTING",
    }).success,
    false,
  );
  assert.equal(
    publicRequestSchema.safeParse({ ...validRequest(), name: " " }).success,
    false,
  );
  assert.equal(
    publicRequestSchema.safeParse({
      ...validRequest(),
      notes: "x".repeat(1001),
    }).success,
    false,
  );
});

test("rejects client-controlled status or identity fields", () => {
  assert.equal(
    publicRequestSchema.safeParse({ ...validRequest(), status: "CLOSED" })
      .success,
    false,
  );
  assert.equal(
    publicRequestSchema.safeParse({
      ...validRequest(),
      assignedById: "someone",
    }).success,
    false,
  );
});
