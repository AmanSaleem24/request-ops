import type { Metadata } from "next";
import { SignOutButton } from "@clerk/nextjs";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RequestStatus, ServiceType } from "@/generated/prisma/enums";
import { listStaffRequests, type StaffRequestRow } from "@/lib/list-staff-requests";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";
import {
  parseStaffRequestQuery,
  staffRequestHref,
  type StaffRequestQuery,
} from "@/lib/staff-request-query";

export const metadata: Metadata = { title: "Staff console" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const preferredDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const createdAtFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric",
  minute: "2-digit", timeZone: "Asia/Kolkata",
});

function label(value: string): string {
  if (value === "AC_REPAIR") return "AC Repair";
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    NEW: "bg-sky-50 text-sky-800 ring-sky-200",
    CONTACTED: "bg-amber-50 text-amber-800 ring-amber-200",
    MATCHED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    CLOSED: "bg-slate-100 text-slate-700 ring-slate-200",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${colors[status] ?? colors.CLOSED}`}>{label(status)}</span>;
}

function RequestFilters({ query }: { query: StaffRequestQuery }) {
  const fieldClass =
    "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-200";

  return (
    <form action="/staff" method="get" className="mb-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-slate-700">
          Status
          <select name="status" defaultValue={query.status ?? ""} className={fieldClass}>
            <option value="">All statuses</option>
            {Object.values(RequestStatus).map((status) => (
              <option key={status} value={status}>{label(status)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Service
          <select name="serviceType" defaultValue={query.serviceType ?? ""} className={fieldClass}>
            <option value="">All services</option>
            {Object.values(ServiceType).map((service) => (
              <option key={service} value={service}>{label(service)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          City
          <input name="city" type="search" maxLength={100} defaultValue={query.city ?? ""} placeholder="Any city" className={fieldClass} />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Name or phone
          <input name="search" type="search" maxLength={100} defaultValue={query.search ?? ""} placeholder="Search requests" className={fieldClass} />
        </label>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">Apply filters</button>
        <Link href="/staff" className="text-sm font-medium text-slate-700 underline">Clear filters</Link>
      </div>
    </form>
  );
}

function RequestTable({
  requests,
  filtered,
}: {
  requests: StaffRequestRow[];
  filtered: boolean;
}) {
  if (requests.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
        <p className="font-medium text-slate-900">
          {filtered ? "No requests match these filters" : "No requests on this page"}
        </p>
        <p className="mt-2 text-sm text-slate-600">
          {filtered ? "Try changing or clearing the filters." : "New public submissions will appear here."}
        </p>
      </div>
    );
  }

  return (
    <>
      <ul className="space-y-3 md:hidden" aria-label="Requests">
        {requests.map((request) => (
          <li key={request.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{request.name}</p>
                <p className="mt-1 text-sm text-slate-600">{label(request.serviceType)}</p>
              </div>
              <StatusBadge status={request.status} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div><dt className="text-slate-500">Phone</dt><dd className="mt-0.5 text-slate-900">{request.phone}</dd></div>
              <div><dt className="text-slate-500">Area</dt><dd className="mt-0.5 text-slate-900">{request.area}, {request.city}</dd></div>
              <div><dt className="text-slate-500">Preferred</dt><dd className="mt-0.5 text-slate-900">{preferredDateFormatter.format(new Date(`${request.preferredDate}T00:00:00Z`))}</dd></div>
              <div><dt className="text-slate-500">Received</dt><dd className="mt-0.5 text-slate-900">{createdAtFormatter.format(new Date(request.createdAt))}</dd></div>
              <div><dt className="text-slate-500">Language</dt><dd className="mt-0.5 text-slate-900">{label(request.language)}</dd></div>
            </dl>
            <p className="mt-4 break-all border-t border-slate-100 pt-3 font-mono text-xs text-slate-500">{request.id}</p>
            <Link href={`/staff/requests/${request.id}`} className="mt-3 inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2">View details for {request.name}</Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
      <table className="w-full min-w-[950px] border-collapse text-left text-sm">
        <caption className="sr-only">Staff request list, newest first</caption>
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>
            <th scope="col" className="px-5 py-4">Customer</th>
            <th scope="col" className="px-5 py-4">Service</th>
            <th scope="col" className="px-5 py-4">Location</th>
            <th scope="col" className="px-5 py-4">Preferred date</th>
            <th scope="col" className="px-5 py-4">Received</th>
            <th scope="col" className="px-5 py-4">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {requests.map((request) => (
            <tr key={request.id} className="align-top">
              <td className="px-5 py-4">
                <p className="font-semibold text-slate-900">{request.name}</p>
                <p className="mt-1 text-slate-600">{request.phone}</p>
                <p className="mt-2 max-w-48 break-all font-mono text-xs text-slate-500">{request.id}</p>
                <Link href={`/staff/requests/${request.id}`} className="mt-2 inline-block font-semibold text-emerald-700 underline underline-offset-2">View details<span className="sr-only"> for {request.name}</span></Link>
              </td>
              <td className="px-5 py-4 text-slate-800">{label(request.serviceType)}<span className="mt-1 block text-xs text-slate-500">{label(request.language)}</span></td>
              <td className="px-5 py-4 text-slate-800">{request.area}<span className="mt-1 block text-xs text-slate-500">{request.city}</span></td>
              <td className="whitespace-nowrap px-5 py-4 text-slate-800">{preferredDateFormatter.format(new Date(`${request.preferredDate}T00:00:00Z`))}</td>
              <td className="whitespace-nowrap px-5 py-4 text-slate-800">{createdAtFormatter.format(new Date(request.createdAt))}</td>
              <td className="px-5 py-4"><StatusBadge status={request.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </>
  );
}

async function StaffContent({ searchParams }: { searchParams: SearchParams }) {
  let staff;
  try {
    staff = await requireStaff();
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return (
        <section className="max-w-xl rounded-xl border border-amber-200 bg-white p-8 shadow-sm">
          <h2 className="text-xl font-semibold text-slate-900">Staff access denied</h2>
          <p className="mt-3 text-sm text-slate-600">This account has not been approved for the operations console.</p>
          <SignOutButton redirectUrl="/staff/sign-in">
            <button className="mt-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white">Sign out</button>
          </SignOutButton>
        </section>
      );
    }
    throw error;
  }

  const parsed = parseStaffRequestQuery(await searchParams);
  const query = parsed.success ? parsed.data : null;
  const result = query ? await listStaffRequests(query) : null;

  return (
    <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-600">Signed in as <span className="font-medium text-slate-900">{staff.email}</span></p>
        <SignOutButton redirectUrl="/staff/sign-in">
          <button className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50">Sign out</button>
        </SignOutButton>
      </div>
      {query && <RequestFilters query={query} />}
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Requests</h2>
          <p className="mt-1 text-sm text-slate-600">Newest first · 20 per page</p>
        </div>
        {result && <span className="text-sm text-slate-600">Page {result.page}</span>}
      </div>
      {result ? (
        <>
          <RequestTable
            requests={result.requests}
            filtered={Boolean(query?.status || query?.serviceType || query?.city || query?.search)}
          />
          <nav className="mt-5 flex items-center justify-between gap-4" aria-label="Request pages">
            {result.page > 1 && query ? <Link href={staffRequestHref(query, result.page - 1)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50">Previous</Link> : <span />}
            {result.hasNextPage && query && <Link href={staffRequestHref(query, result.page + 1)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50">Next</Link>}
          </nav>
        </>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="font-medium text-slate-900">Invalid request filters</p>
          <Link href="/staff" className="mt-3 inline-block text-sm font-medium text-emerald-700 underline">Clear filters</Link>
        </div>
      )}
    </>
  );
}

export default function StaffPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Request Intake</p>
        <h1 className="mb-8 mt-3 text-3xl font-semibold text-slate-900">Staff console</h1>
        <Suspense fallback={<p className="text-sm text-slate-600">Loading requests…</p>}>
          <StaffContent searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
