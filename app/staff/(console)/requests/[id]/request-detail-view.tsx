"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { RequestStatus } from "@/generated/prisma/enums";
import type { ProviderOption } from "@/lib/eligible-providers";
import { preferFreshDetail } from "@/lib/prefer-fresh-detail";
import { buildRequestActivity, type RequestActivity } from "@/lib/request-activity";
import type { StaffRequestDetail } from "@/lib/staff-request-detail";
import { StatusBadge } from "@/components/staff-ui";
import styles from "@/components/prototype.module.css";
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

function Field({ term, children }: { term: string; children: React.ReactNode }) { return <div><dt>{term}</dt><dd>{children}</dd></div>; }
function ActivityItem({ activity, groupedBefore, groupedAfter }: { activity: RequestActivity; groupedBefore: boolean; groupedAfter: boolean }) {
  const isAssignment = activity.kind === "assignment";
  const title = isAssignment ? activity.action === "assigned" ? "Provider assigned" : "Provider reassigned" : activity.isCreation ? "Request created" : activity.fromStatus ? "Status changed" : "Status set";
  const summary = isAssignment ? activity.providerName : activity.isCreation ? `Started as ${label(activity.toStatus)}` : activity.fromStatus ? `${label(activity.fromStatus)} → ${label(activity.toStatus)}` : `Set to ${label(activity.toStatus)}`;
  return <li className={groupedBefore || groupedAfter ? styles["timeline-grouped"] : undefined} data-group-start={groupedAfter && !groupedBefore ? "true" : undefined} data-group-end={groupedBefore && !groupedAfter ? "true" : undefined}>
    <span className={styles["timeline-dot"]} aria-hidden="true" />
    <div className={styles["timeline-content"]}>
      <strong>{title}</strong>
      <p className={styles["timeline-description"]}>{summary}</p>
    </div>
    <time className={styles["timeline-time"]} dateTime={activity.occurredAt}>{instant(activity.occurredAt)}</time>
    <details className={styles["timeline-details"]}>
      <summary>Event details</summary>
      <dl>
        <div><dt>Actor</dt><dd>{activity.actorEmail ?? "System"}</dd></div>
        {isAssignment && <>
          <div><dt>Service</dt><dd>{label(activity.serviceType)}</dd></div>
          <div><dt>Location</dt><dd>{activity.area}, {activity.city}</dd></div>
          <div><dt>Language</dt><dd>{label(activity.language)}</dd></div>
        </>}
      </dl>
    </details>
  </li>;
}
function Detail({ detail, providers, onStatusChanged, onRefresh }: { detail: StaffRequestDetail; providers: ProviderOption[]; onStatusChanged: (status: RequestStatus, updatedAt: string) => Promise<void>; onRefresh: () => Promise<void>; }) {
  const current = detail.currentAssignment;
  const activities = buildRequestActivity(detail);
  return <>
    <section className={styles["request-record"]} aria-labelledby="request-heading"><div className={styles["record-heading"]}><div className={styles["record-identity"]}><span className={styles["record-avatar"]} aria-hidden="true">{detail.name.slice(0, 2).toUpperCase()}</span><div><p className={styles["record-reference"]}>REQUEST <span>·</span> <span className={styles["record-id"]}>{detail.id}</span></p><h1 id="request-heading">{detail.name}</h1></div></div><div className={styles["record-status"]}><StatusBadge status={detail.status} /><p>Received {instant(detail.createdAt)}</p></div></div>
    <dl className={styles["record-facts"]}><Field term="Phone"><a href={`tel:${detail.phone}`}>{detail.phone}</a></Field><Field term="Service">{label(detail.serviceType)}</Field><Field term="Location">{detail.area}, {detail.city}</Field><Field term="Preferred date"><time dateTime={detail.preferredDate}>{dateOnly(detail.preferredDate)}</time></Field><Field term="Language">{label(detail.language)}</Field><Field term="Last updated"><time dateTime={detail.updatedAt}>{instant(detail.updatedAt)}</time></Field></dl>{detail.duplicates && detail.duplicates.count > 0 && <aside className={styles["duplicate-warning"]} aria-label="Possible duplicate requests"><strong>Possible duplicate:</strong> {detail.duplicates.count} similar {detail.duplicates.count === 1 ? "request" : "requests"} submitted within {detail.duplicates.windowHours} hours of this request. <span>{detail.duplicates.ids.map((id, index) => <span key={id}>{index > 0 ? " · " : ""}<Link href={`/staff/requests/${id}`}>View request {index + 1}</Link></span>)}{detail.duplicates.count > detail.duplicates.ids.length ? ` · ${detail.duplicates.count - detail.duplicates.ids.length} more` : ""}</span></aside>}<div className={styles["record-note"]}><span className={styles["record-note-icon"]} aria-hidden="true">▤</span><div><h2>Customer note</h2><p>{detail.notes || "None provided"}</p></div></div></section>
    <div className={styles["detail-grid"]}>
      <section className={`${styles.panel} ${styles["manage-card"]}`} aria-labelledby="manage-heading">
        <header className={styles["manage-header"]}><h2 id="manage-heading">Manage request</h2><StatusBadge status={detail.status} /></header>
        <div className={styles["manage-body"]}>
          <div className={styles["manage-provider"]}>
            <h3 id="provider-heading">Service provider</h3>
            {current ? <div className={styles["provider-summary"]}>
              <strong>{current.provider.name}</strong>
              {!current.provider.isActive && <span className={styles["inactive-label"]}>Inactive</span>}
              <p>{label(current.provider.serviceType)} · {current.provider.area}, {current.provider.city} · {label(current.provider.language)} · <a href={`tel:${current.provider.phone}`}>{current.provider.phone}</a></p>
            </div> : <p className={styles["provider-empty"]}>No provider assigned</p>}
            <AssignmentForm requestId={detail.id} currentProviderId={current?.provider.id ?? null} serviceType={detail.serviceType} city={detail.city} area={detail.area} language={detail.language} closed={detail.status === "CLOSED"} providers={providers} onRefresh={onRefresh} />
          </div>
          <StatusControls requestId={detail.id} status={detail.status} hasProvider={Boolean(current)} onStatusChanged={onStatusChanged} onRefresh={onRefresh} />
        </div>
      </section>
      <section className={`${styles.panel} ${styles["activity-card"]}`} aria-labelledby="timeline-heading"><h2 id="timeline-heading"><span className={styles["section-icon"]} aria-hidden="true">◴</span>Activity timeline</h2>{activities.length ? <ol className={styles.timeline} aria-label="Request activity, newest first">{activities.map((activity, index) => <ActivityItem key={`${activity.kind}:${activity.id}`} activity={activity} groupedBefore={activities[index - 1]?.occurredAt === activity.occurredAt} groupedAfter={activities[index + 1]?.occurredAt === activity.occurredAt} />)}</ol> : <p className={styles.help}>No activity recorded yet.</p>}</section>
    </div>
  </>;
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
