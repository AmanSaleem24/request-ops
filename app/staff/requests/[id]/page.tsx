import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { findStaffRequest } from "@/lib/find-staff-request";
import { findEligibleProviders } from "@/lib/find-eligible-providers";
import { getProtectedEligibleProviders, type ProviderOption } from "@/lib/eligible-providers";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";
import { getProtectedRequestDetail, type StaffRequestDetail } from "@/lib/staff-request-detail";
import { buildRequestActivity, type RequestActivity } from "@/lib/request-activity";
import AssignmentForm from "./assignment-form";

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

function ActivityItem({ activity }: { activity: RequestActivity }) {
  const isAssignment = activity.kind === "assignment";
  const title = isAssignment
    ? activity.action === "assigned" ? "Provider assigned" : "Provider reassigned"
    : activity.isCreation ? "Request created" : activity.fromStatus ? "Status changed" : "Status set";
  const detail = isAssignment
    ? `${activity.providerName} · ${label(activity.serviceType)} · ${activity.area}, ${activity.city} · ${label(activity.language)}`
    : activity.isCreation ? `Started as ${label(activity.toStatus)}`
      : activity.fromStatus ? `${label(activity.fromStatus)} → ${label(activity.toStatus)}`
        : `Set to ${label(activity.toStatus)}`;
  return (
    <li className="flex gap-3 py-3.5">
      <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${isAssignment ? "bg-emerald-500" : "bg-sky-500"}`} />
      <div className="min-w-0 flex-1 sm:flex sm:items-start sm:justify-between sm:gap-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-0.5 break-words text-sm text-slate-700">{detail}</p>
          <p className="mt-0.5 text-xs text-slate-500">{activity.actorEmail ?? "System"}</p>
        </div>
        <time dateTime={activity.occurredAt} className="mt-1 block shrink-0 text-xs text-slate-500 sm:mt-0">{instant(activity.occurredAt)}</time>
      </div>
    </li>
  );
}

function ActivityTimeline({ detail }: { detail: StaffRequestDetail }) {
  const activities = buildRequestActivity(detail);
  return (
    <section aria-labelledby="timeline-heading" className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <h2 id="timeline-heading" className="text-xl font-semibold text-slate-900">Activity timeline</h2>
      {activities.length === 0 ? <p className="mt-4 text-sm text-slate-600">No activity recorded yet.</p> : (
        <ol className="mt-3 divide-y divide-slate-100" aria-label="Request activity, newest first">
          {activities.map((activity) => <ActivityItem key={`${activity.kind}:${activity.id}`} activity={activity} />)}
        </ol>
      )}
    </section>
  );
}

function Detail({ detail, providers }: { detail: StaffRequestDetail; providers: ProviderOption[] }) {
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
        <h2 id="assignment-heading" className="text-xl font-semibold text-slate-900">Provider assignment</h2>
        {current ? (
          <div className="mt-4 border-l-2 border-emerald-500 pl-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current provider</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-semibold text-slate-900">{current.provider.name}</p>
              {!current.provider.isActive && <span className="text-xs font-medium text-amber-700">Inactive</span>}
              <a href={`tel:${current.provider.phone}`} className="text-sm text-emerald-700 underline underline-offset-2">{current.provider.phone}</a>
            </div>
            <p className="mt-1 text-sm text-slate-600">{label(current.provider.serviceType)} · {current.provider.area}, {current.provider.city} · {label(current.provider.language)}</p>
          </div>
        ) : <p className="mt-4 text-sm text-slate-600">{detail.status === "CLOSED" ? "No provider assigned." : "Unassigned. Choose an active provider below."}</p>}
        <AssignmentForm
          requestId={detail.id}
          currentProviderId={current?.provider.id ?? null}
          serviceType={detail.serviceType}
          closed={detail.status === "CLOSED"}
          providers={providers}
        />
      </section>

      <ActivityTimeline detail={detail} />
    </div>
  );
}

async function RequestContent({ params }: { params: Promise<{ id: string }> }) {
  let result;
  let providers: ProviderOption[] = [];
  try {
    const { id } = await params;
    result = await getProtectedRequestDetail(id, requireStaff, findStaffRequest);
    if (result.kind === "ok" && result.detail.status !== "CLOSED") {
      providers = await getProtectedEligibleProviders(
        result.detail,
        requireStaff,
        findEligibleProviders,
      );
    }
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return <div className="rounded-xl border border-amber-200 bg-white p-8 shadow-sm"><h2 className="text-xl font-semibold">Staff access denied</h2><p className="mt-2 text-sm text-slate-600">This account has not been approved for the operations console.</p></div>;
    }
    throw error;
  }
  if (result.kind !== "ok") notFound();
  return <Detail detail={result.detail} providers={providers} />;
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
