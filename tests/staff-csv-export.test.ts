import assert from "node:assert/strict";
import test from "node:test";
import { csvCell, csvExportHref, csvLine, staffCsvExportResponse, type CsvRow } from "../lib/staff-csv-export.ts";
import { StaffAuthorizationError } from "../lib/staff-authorization.ts";

const staff = async () => ({ id: "staff", email: "staff@example.invalid" });
const row = (number: number): CsvRow => ({ id: String(number).padStart(4, "0"), name: number === 1 ? '=SUM(1,1)' : "राम, \"Asha\"\nMehta", phone: "9876543210", serviceType: "PLUMBING", city: "Mumbai", area: "Andheri", preferredDate: new Date("2027-01-02T00:00:00Z"), language: "HINDI", status: "NEW", assignments: [], createdAt: new Date("2027-01-01T00:00:00Z"), updatedAt: new Date("2027-01-01T00:00:00Z") });

test("CSV escapes formulas, quotes, newlines, commas and Unicode", () => {
  assert.equal(csvCell('  =HYPERLINK("x")'), '"\'  =HYPERLINK(""x"")"');
  assert.match(csvLine(row(1)), /"'=SUM\(1,1\)"/);
  assert.match(csvLine(row(2)), /"राम, ""Asha""\nMehta"/);
});

test("CSV export authorizes, validates filters, and emits filtered batches beyond a list page", async () => {
  let queried = false;
  const url = "http://localhost/api/staff/requests/export?status=NEW&city=Mumbai&search=Asha";
  const denied = await staffCsvExportResponse(new Request(url), async () => { throw new StaffAuthorizationError("FORBIDDEN"); }, async () => { queried = true; return []; });
  assert.equal(denied.status, 403);
  assert.equal(queried, false);
  const invalid = await staffCsvExportResponse(new Request(`${url}&permission=admin`), staff, async () => { queried = true; return []; });
  assert.equal(invalid.status, 400);
  assert.equal(queried, false);
  let calls = 0;
  const response = await staffCsvExportResponse(new Request(url), staff, async (query, cursor) => {
    calls++;
    assert.equal(query.status, "NEW");
    assert.equal(query.city, "Mumbai");
    assert.equal(query.search, "Asha");
    if (calls === 1) { assert.equal(cursor, undefined); return Array.from({ length: 200 }, (_, index) => row(index + 1)); }
    assert.equal(cursor?.id, "0200");
    return [row(201)];
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("Content-Type"), "text/csv; charset=utf-8");
  assert.match(response.headers.get("Content-Disposition") ?? "", /attachment/);
  assert.equal((await response.text()).split("\r\n").length - 2, 201);
  assert.equal(calls, 2);
  assert.equal(csvExportHref({ page: 3, status: "NEW", city: "Mumbai", area: undefined, serviceType: undefined, search: "Asha" }), "/api/staff/requests/export?status=NEW&city=Mumbai&search=Asha");
});

test("empty CSV includes a header and an initial store failure is a 500", async (context) => {
  const empty = await staffCsvExportResponse(new Request("http://localhost/api/staff/requests/export"), staff, async () => []);
  assert.equal((await empty.text()).split("\r\n").length, 2);
  context.mock.method(console, "error", () => {});
  const failed = await staffCsvExportResponse(new Request("http://localhost/api/staff/requests/export"), staff, async () => { throw new Error("db failed"); });
  assert.equal(failed.status, 500);
});
