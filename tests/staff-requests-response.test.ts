import assert from "node:assert/strict";
import test from "node:test";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";
import { parseStaffRequestPage } from "../lib/staff-request-pagination.ts";
import {
  parseStaffRequestQuery,
  staffRequestHref,
  staffRequestWhere,
} from "../lib/staff-request-query.ts";
import { staffRequestsResponse } from "../lib/staff-requests-response.ts";

const approvedStaff = async () => ({ id: "staff-id", email: "staff@example.invalid" });

test("staff request page accepts only bounded positive page numbers", () => {
  assert.equal(parseStaffRequestPage(undefined), 1);
  assert.equal(parseStaffRequestPage("20"), 20);
  for (const value of ["0", "-1", "1.5", "01", "1001", "abc", ["1", "2"]]) {
    assert.equal(parseStaffRequestPage(value), null);
  }
});

test("filters accept Prisma enums, trim text, and preserve values in page links", () => {
  const parsed = parseStaffRequestQuery({
    status: "NEW",
    serviceType: "AC_REPAIR",
    city: " Mumbai ",
    area: " Andheri ",
    search: " Asha ",
    page: "2",
  });
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.deepEqual(parsed.data, {
    status: "NEW",
    serviceType: "AC_REPAIR",
    city: "Mumbai",
    area: "Andheri",
    search: "Asha",
    page: 2,
  });
  assert.equal(
    staffRequestHref(parsed.data, 3),
    "/staff?status=NEW&serviceType=AC_REPAIR&city=Mumbai&area=Andheri&search=Asha&page=3",
  );
});

test("filters reject unknown enums, repeated values, and oversized searches", () => {
  for (const input of [
    { status: "PENDING" },
    { serviceType: "PAINTING" },
    { city: ["Mumbai", "Pune"] },
    { area: "x".repeat(151) },
    { search: "x".repeat(101) },
  ]) {
    const parsed = parseStaffRequestQuery(input);
    assert.equal(parsed.success, false);
    if (!parsed.success) assert.equal(parsed.code, "INVALID_FILTERS");
  }
});

test("validated filters become Prisma request conditions", () => {
  const parsed = parseStaffRequestQuery({
    status: "MATCHED",
    serviceType: "PLUMBING",
    city: "Pune",
    area: "Baner",
    search: "Asha",
  });
  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.deepEqual(staffRequestWhere(parsed.data), {
    status: "MATCHED",
    serviceType: "PLUMBING",
    city: { contains: "Pune", mode: "insensitive" },
    area: { contains: "Baner", mode: "insensitive" },
    OR: [
      { name: { contains: "Asha", mode: "insensitive" } },
      { phone: { contains: "Asha" } },
    ],
  });
});

test("staff request API denies signed-out and unapproved users before querying requests", async () => {
  for (const code of ["UNAUTHENTICATED", "FORBIDDEN"] as const) {
    let queried = false;
    const response = await staffRequestsResponse(
      new Request("http://localhost/api/staff/requests"),
      async () => { throw new StaffAuthorizationError(code); },
      async () => { queried = true; throw new Error("Should not query"); },
    );
    assert.equal(response.status, code === "UNAUTHENTICATED" ? 401 : 403);
    assert.equal(response.headers.get("Location"), null);
    assert.equal(queried, false);
    assert.equal((await response.json()).error.code, code);
  }
});

test("staff request API passes validated filters and page to the list query", async () => {
  const response = await staffRequestsResponse(
    new Request("http://localhost/api/staff/requests?page=2&status=NEW&city=Mumbai&area=Andheri"),
    approvedStaff,
    async (query) => {
      assert.deepEqual(query, {
        page: 2,
        status: "NEW",
        serviceType: undefined,
        city: "Mumbai",
        area: "Andheri",
        search: undefined,
      });
      return { requests: [], page: query.page, hasNextPage: false };
    },
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await response.json(), {
    requests: [], page: 2, hasNextPage: false,
  });
});

test("staff request API rejects invalid and duplicate filter parameters", async () => {
  for (const [query, code] of [
    ["page=0", "INVALID_PAGE"],
    ["page=1&page=2", "INVALID_PAGE"],
    ["status=PENDING", "INVALID_FILTERS"],
    ["status=NEW&status=CLOSED", "INVALID_FILTERS"],
    ["status=NEW&permission=admin", "INVALID_FILTERS"],
  ]) {
    const response = await staffRequestsResponse(
      new Request(`http://localhost/api/staff/requests?${query}`),
      approvedStaff,
      async () => { throw new Error("Should not query"); },
    );
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, code);
  }
});
