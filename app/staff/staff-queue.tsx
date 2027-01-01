"use client";

import { useCallback, useEffect, useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RequestStatus, ServiceType } from "@/generated/prisma/enums";
import { StatusBadge } from "@/components/staff-ui";
import { QueueRowsSkeleton } from "@/components/skeletons";
import styles from "@/components/prototype.module.css";
import type { StaffRequestPage, StaffRequestRow } from "@/lib/list-staff-requests";
import { parseStaffRequestQuery, staffRequestHref, type StaffRequestQuery } from "@/lib/staff-request-query";
import { csvExportHref } from "@/lib/staff-csv-export";

const preferred = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const received = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
function label(value: string) { return value === "AC_REPAIR" ? "AC Repair" : value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()); }
function requestQuery(url: URL): StaffRequestQuery | null {
  const values: Record<string, string | string[]> = {};
  for (const key of url.searchParams.keys()) {
    const matches = url.searchParams.getAll(key);
    values[key] = matches.length > 1 ? matches : matches[0];
  }
  const parsed = parseStaffRequestQuery(values);
  return parsed.success ? parsed.data : null;
}
function isOrdinaryClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function RequestTable({ requests, filtered }: { requests: StaffRequestRow[]; filtered: boolean }) {
  const router = useRouter();
  if (!requests.length) return <div className={styles.empty}><h2>{filtered ? "No requests match these filters" : "No requests on this page"}</h2><p>{filtered ? "Try changing or clearing the filters." : "New public submissions will appear here."}</p></div>;
  return <table className={styles["request-table"]}><caption className={styles["sr-only"]}>Staff request list, newest first</caption><thead><tr><th scope="col">Customer</th><th scope="col">Service</th><th scope="col">Location</th><th scope="col">Status</th><th scope="col">Received</th><th scope="col">Preferred</th><th scope="col"><span className={styles["sr-only"]}>Details</span></th></tr></thead><tbody>{requests.map((request, index) => <tr key={request.id} className={styles["clickable-row"]} onClick={event => { if (event.target instanceof Element && event.target.closest("a")) return; router.push(`/staff/requests/${request.id}`); }}>
    <td className={styles.customer}><span className={`${styles["customer-avatar"]} ${styles[`tone-${index % 4}`]}`} aria-hidden="true">{request.name.slice(0, 2).toUpperCase()}</span><div><Link className={styles["row-link"]} href={`/staff/requests/${request.id}`}>{request.name}<span className={styles["sr-only"]}> — view request details</span></Link><small>{request.phone}</small><small className={styles["row-id"]}>{request.id}</small></div></td>
    <td className={styles["table-service"]}>{label(request.serviceType)}<small>{label(request.language)}</small></td><td className={styles["table-location"]}>{request.area}<small>{request.city}</small></td>
    <td className={styles["table-status"]}><StatusBadge status={request.status} /></td><td className={styles["table-date"]}>{received.format(new Date(request.createdAt))}</td><td className={styles["table-preferred"]}>{preferred.format(new Date(`${request.preferredDate}T00:00:00Z`))}</td><td className={styles["table-arrow"]}><span aria-hidden="true">→</span></td>
  </tr>)}</tbody></table>;
}

export default function StaffQueue({ initialQuery, initialPage }: { initialQuery: StaffRequestQuery; initialPage: StaffRequestPage }) {
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(initialPage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const load = useCallback(async (url: URL, push: boolean) => {
    const nextQuery = requestQuery(url);
    if (!nextQuery) { setError("Invalid request filters. Reset the filters and try again."); return; }
    if (push) window.history.pushState(null, "", `${url.pathname}${url.search}`);
    setQuery(nextQuery);
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(`/api/staff/requests${url.search}`, { cache: "no-store" });
      if (response.status === 401) { router.push("/staff/sign-in"); return; }
      if (response.status === 403) { router.refresh(); return; }
      if (!response.ok) throw new Error("Unable to load requests. Please try again.");
      const result: StaffRequestPage = await response.json();
      if (!Array.isArray(result.requests) || typeof result.page !== "number") throw new Error("Unable to load requests. Please try again.");
      if (`${url.pathname}${url.search}` === `${window.location.pathname}${window.location.search}`) setPage(result);
    } catch (cause) {
      if (`${url.pathname}${url.search}` === `${window.location.pathname}${window.location.search}`) setError(cause instanceof Error ? cause.message : "Unable to load requests. Please try again.");
    } finally {
      if (`${url.pathname}${url.search}` === `${window.location.pathname}${window.location.search}`) setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const onPopState = () => void load(new URL(window.location.href), false);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [load]);

  function follow(event: MouseEvent<HTMLAnchorElement>, href: string) {
    if (!isOrdinaryClick(event)) return;
    event.preventDefault();
    void load(new URL(href, window.location.href), true);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next: StaffRequestQuery = { page: 1, status: query.status, serviceType: form.get("serviceType") as ServiceType || undefined, city: String(form.get("city") ?? "").trim() || undefined, area: String(form.get("area") ?? "").trim() || undefined, search: String(form.get("search") ?? "").trim() || undefined };
    void load(new URL(staffRequestHref(next, 1), window.location.href), true);
  }
  const filtered = Boolean(query.status || query.serviceType || query.city || query.area || query.search);
  return <section className={styles["queue-panel"]} aria-label="Request queue">
    <nav className={styles["queue-tabs"]} aria-label="Filter by status">{[null, ...Object.values(RequestStatus)].map(status => { const href = staffRequestHref({ ...query, status: status ?? undefined }, 1); return <Link key={status ?? "all"} href={href} onClick={event => follow(event, href)} className={`${styles["queue-tab"]} ${(query.status ?? null) === status ? styles.selected : ""}`} aria-current={(query.status ?? null) === status ? "page" : undefined}>{status ? label(status) : "All requests"}</Link>; })}</nav>
    <form key={staffRequestHref(query, 1)} action="/staff" method="get" className={styles["filter-bar"]} onSubmit={submit}>
      {query.status && <input type="hidden" name="status" value={query.status} />}
      <label className={styles["search-field"]}><span className={styles["sr-only"]}>Name or phone</span><span className={styles["search-icon"]} aria-hidden="true" /><input name="search" type="search" maxLength={100} defaultValue={query.search ?? ""} placeholder="Search name or phone" /></label>
      <label><span className={styles["sr-only"]}>Service</span><select name="serviceType" defaultValue={query.serviceType ?? ""}><option value="">All services</option>{Object.values(ServiceType).map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
      <label><span className={styles["sr-only"]}>City</span><input name="city" type="search" maxLength={100} defaultValue={query.city ?? ""} placeholder="Any city" /></label>
      <label><span className={styles["sr-only"]}>Area</span><input name="area" type="search" maxLength={150} defaultValue={query.area ?? ""} placeholder="Any area" /></label>
      <button type="submit" className={`${styles.button} ${styles.primary}`}>Apply filters</button>
      <a className={`${styles.button} ${styles.secondary}`} href={csvExportHref(query)}>Export CSV</a>
      {(query.serviceType || query.city || query.area || query.search) && (() => { const href = staffRequestHref({ ...query, serviceType: undefined, city: undefined, area: undefined, search: undefined }, 1); return <Link className={styles["text-link"]} href={href} onClick={event => follow(event, href)}>Clear</Link>; })()}
    </form>
    <div className={styles["queue-results"]} aria-busy={loading}>{loading ? <QueueRowsSkeleton /> : error ? <div className={styles.empty} role="alert"><h2>Unable to load requests</h2><p>{error}</p><button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => void load(new URL(window.location.href), false)}>Try again</button></div> : <><RequestTable requests={page.requests} filtered={filtered} /><nav className={styles.pagination} aria-label="Request pages"><span>Page {page.page} · Newest first</span><div>{page.page > 1 ? (() => { const href = staffRequestHref(query, page.page - 1); return <Link className={`${styles.button} ${styles.secondary}`} href={href} onClick={event => follow(event, href)}>‹ Previous</Link>; })() : <span className={`${styles.button} ${styles.disabled}`}>‹ Previous</span>}{page.hasNextPage ? (() => { const href = staffRequestHref(query, page.page + 1); return <Link className={`${styles.button} ${styles.secondary}`} href={href} onClick={event => follow(event, href)}>Next ›</Link>; })() : <span className={`${styles.button} ${styles.disabled}`}>Next ›</span>}</div></nav></>}</div>
  </section>;
}
