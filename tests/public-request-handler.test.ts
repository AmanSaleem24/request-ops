import assert from "node:assert/strict";
import test from "node:test";
import { Language, ServiceType } from "../generated/prisma/enums.ts";
import { handlePublicRequest as handleProductionRequest } from "../lib/public-request-handler.ts";
import { todayInIndia } from "../lib/request-validation.ts";

const handleTestRequest = (request: Request, save: Parameters<typeof handleProductionRequest>[1]) => handleProductionRequest(request, save, async () => ({ allowed: true, retryAfter: 600 }));

const validBody = {
  name: "Asha Mehta",
  phone: "+91 9876543210",
  serviceType: ServiceType.PLUMBING,
  city: "Mumbai",
  area: "Andheri West",
  preferredDate: todayInIndia(),
  language: Language.HINDI,
};

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("returns 201 and the ID for a valid anonymous submission", async () => {
  const response = await handleTestRequest(
    jsonRequest(validBody),
    async (data) => {
      assert.equal(data.phone, "9876543210");
      return "30000000-0000-4000-8000-000000000001";
    },
  );
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    requestId: "30000000-0000-4000-8000-000000000001",
  });
});

test("rejects malformed JSON and unknown privileged fields before saving", async () => {
  let saves = 0;
  const save = async () => {
    saves += 1;
    return "unexpected";
  };
  const malformed = await handleTestRequest(jsonRequest("{broken"), save);
  const tampered = await handleTestRequest(
    jsonRequest({ ...validBody, status: "CLOSED" }),
    save,
  );
  const forgedActor = await handleTestRequest(
    jsonRequest({ ...validBody, changedById: "forged" }),
    save,
  );

  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, "INVALID_JSON");
  assert.equal(tampered.status, 400);
  assert.equal((await tampered.json()).error.code, "VALIDATION_ERROR");
  assert.equal(forgedActor.status, 400);
  assert.equal(saves, 0);
});

test("public submission rejects oversized JSON before saving", async () => {
  let saves = 0;
  const response = await handleTestRequest(
    jsonRequest({ ...validBody, notes: "x".repeat(17_000) }),
    async () => { saves++; return "unexpected"; },
  );
  assert.equal(response.status, 413);
  assert.equal(saves, 0);
});

test("returns a field error for invalid input", async () => {
  const response = await handleTestRequest(
    jsonRequest({ ...validBody, phone: "123" }),
    async () => "unexpected",
  );
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error.code, "VALIDATION_ERROR");
  assert.equal(typeof body.error.fields.phone, "string");
});

test("returns 415 for a non-JSON request", async () => {
  const request = new Request("http://localhost/api/requests", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "hello",
  });
  const response = await handleTestRequest(request, async () => "unexpected");
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error.code, "UNSUPPORTED_MEDIA_TYPE");
});

test("returns a retryable JSON error when saving fails", async (context) => {
  context.mock.method(console, "error", () => {});
  const response = await handleTestRequest(
    jsonRequest(validBody),
    async () => {
      throw new Error("database unavailable");
    },
  );
  assert.equal(response.status, 500);
  assert.equal((await response.json()).error.code, "SAVE_FAILED");
});
