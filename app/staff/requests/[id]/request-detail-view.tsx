"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RequestStatus } from "@/generated/prisma/enums";
import type { ProviderOption } from "@/lib/eligible-providers";
import { preferFreshDetail } from "@/lib/prefer-fresh-detail";
import { buildRequestActivity, type RequestActivity } from "@/lib/request-activity";
import type { StaffRequestDetail } from "@/lib/staff-request-detail";
import AssignmentForm from "./assignment-form";
import StatusControls from "./status-controls";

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

function Detail({ detail, providers, onStatusChanged, onRefresh }: {
  detail: StaffRequestDetail;
  providers: ProviderOption[];
  onStatusChanged: (status: RequestStatus, updatedAt: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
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

      <StatusControls requestId={detail.id} status={detail.status} hasProvider={Boolean(current)}
        onStatusChanged={onStatusChanged} onRefresh={onRefresh} />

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
          onRefresh={onRefresh}
        />
      </section>

      <ActivityTimeline detail={detail} />
    </div>
  );
}

export default function RequestDetailView({ initialDetail, providers }: {
  initialDetail: StaffRequestDetail;
  providers: ProviderOption[];
}) {
  const router = useRouter();
  const [localDetail, setLocalDetail] = useState<StaffRequestDetail | null>(null);
  const detail = localDetail ? preferFreshDetail(localDetail, initialDetail) : initialDetail;

  async function refreshDetail() {
    try {
      const response = await fetch(`/api/staff/requests/${detail.id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Unable to reload request details");
      const fresh: StaffRequestDetail = await response.json();
      if (fresh.id !== detail.id) throw new Error("Unexpected request ID");
      setLocalDetail((current) => current ? preferFreshDetail(current, fresh) : fresh);
    } finally {
      router.refresh();
    }
  }

  async function onStatusChanged(status: RequestStatus, updatedAt: string) {
    // The PATCH response confirms this status before the detail GET completes.
    setLocalDetail((current) => ({ ...(current ? preferFreshDetail(current, initialDetail) : initialDetail), status, updatedAt }));
    await refreshDetail();
  }

  return <Detail detail={detail} providers={providers}
    onStatusChanged={onStatusChanged} onRefresh={refreshDetail} />;
}

