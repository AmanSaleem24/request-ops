import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { findStaffRequest } from "@/lib/find-staff-request";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";
import { getProtectedRequestDetail, type StaffRequestDetail } from "@/lib/staff-request-detail";

export const metadata: Metadata = { title: "Request details | Staff console" };

const dateOnlyFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const instantFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "Asia/Kolkata", timeZoneName: "short",
});

function label(value: string): string {
  if (value === "AC_REPAIR") return "AC Repair";
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateOnly(value: string): string {
  return dateOnlyFormat.format(new Date(`${value}T00:00:00Z`));
}

function instant(value: string): string {
  return instantFormat.format(new Date(value));
}

function Field({ term, children }: { term: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-slate-500">{term}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-900">{children}</dd></div>;
}

function Detail({ detail }: { detail: StaffRequestDetail }) {
  const current = detail.currentAssignment;
  return (
    <div className="space-y-6">
      <section aria-labelledby="request-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 id="request-heading" className="text-xl font-semibold text-slate-900">Customer request</h2>
          <span className="rounded-full bg-sky-50 px-3 py-1 text-sm font-semibold text-sky-800 ring-1 ring-sky-200">{label(detail.status)}</span>
        </div>
        <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field term="Request ID"><span className="break-all font-mono text-xs">{detail.id}</span></Field>
          <Field term="Name">{detail.name}</Field>
          <Field term="Phone"><a href={`tel:${detail.phone}`} className="text-emerald-700 underline">{detail.phone}</a></Field>
          <Field term="Service type">{label(detail.serviceType)}</Field>
          <Field term="City">{detail.city}</Field>
          <Field term="Area">{detail.area}</Field>
          <Field term="Preferred date"><time dateTime={detail.preferredDate}>{dateOnly(detail.preferredDate)}</time></Field>
          <Field term="Preferred language">{label(detail.language)}</Field>
          <Field term="Current status">{label(detail.status)}</Field>
          <Field term="Created"><time dateTime={detail.createdAt}>{instant(detail.createdAt)}</time></Field>
          <Field term="Updated"><time dateTime={detail.updatedAt}>{instant(detail.updatedAt)}</time></Field>
          <Field term="Notes">{detail.notes || "None provided"}</Field>
        </dl>
      </section>

      <section aria-labelledby="assignment-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 id="assignment-heading" className="text-xl font-semibold text-slate-900">Provider assignments</h2>
        {current ? (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Current assigned provider</p>
            <p className="mt-1 font-semibold text-slate-900">{current.provider.name}</p>
            <p className="mt-1 text-sm text-slate-700">{label(current.provider.serviceType)} · {current.provider.area}, {current.provider.city}</p>
          </div>
        ) : <p className="mt-4 text-sm text-slate-600">No provider assigned yet.</p>}
        {detail.assignments.length > 0 && (
          <ol className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
            {detail.assignments.map((assignment) => (
              <li key={assignment.id} className="py-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">{assignment.provider.name}{assignment.id === current?.id ? " · Current" : ""}</p>
                  <time dateTime={assignment.assignedAt} className="text-slate-600">{instant(assignment.assignedAt)}</time>
                </div>
                <p className="mt-1 text-slate-700">{label(assignment.provider.serviceType)} · {assignment.provider.area}, {assignment.provider.city} · {label(assignment.provider.language)}</p>
                <p className="mt-1 text-slate-600">Phone: {assignment.provider.phone} · {assignment.provider.isActive ? "Active" : "Inactive"}</p>
                <p className="mt-1 text-slate-600">Assigned by {assignment.assignedBy.email}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="timeline-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 id="timeline-heading" className="text-xl font-semibold text-slate-900">Status timeline</h2>
        {detail.statusEvents.length === 0 ? <p className="mt-4 text-sm text-slate-600">No status events recorded.</p> : (
          <ol className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
            {detail.statusEvents.map((event) => (
              <li key={event.id} className="py-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-semibold text-slate-900">{event.fromStatus ? `${label(event.fromStatus)} → ${label(event.toStatus)}` : `Created as ${label(event.toStatus)}`}</p>
                  <time dateTime={event.createdAt} className="text-slate-600">{instant(event.createdAt)}</time>
                </div>
                <p className="mt-1 text-slate-600">{event.changedBy ? `Changed by ${event.changedBy.email}` : "System created"}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

async function RequestContent({ params }: { params: Promise<{ id: string }> }) {
  let result;
  try {
    const { id } = await params;
    result = await getProtectedRequestDetail(id, requireStaff, findStaffRequest);
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return <div className="rounded-xl border border-amber-200 bg-white p-8 shadow-sm"><h2 className="text-xl font-semibold">Staff access denied</h2><p className="mt-2 text-sm text-slate-600">This account has not been approved for the operations console.</p></div>;
    }
    throw error;
  }
  if (result.kind !== "ok") notFound();
  return <Detail detail={result.detail} />;
}

export default function StaffRequestPage({ params }: PageProps<"/staff/requests/[id]">) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/staff" className="text-sm font-semibold text-emerald-700 underline underline-offset-2">← Back to requests</Link>
        <p className="mt-7 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Request Intake</p>
        <h1 className="mb-8 mt-3 text-3xl font-semibold text-slate-900">Request details</h1>
        <Suspense fallback={<p role="status" className="text-sm text-slate-600">Loading request details…</p>}>
          <RequestContent params={params} />
        </Suspense>
      </div>
    </main>
  );
}
