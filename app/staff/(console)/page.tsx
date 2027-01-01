import type { Metadata } from "next";
import { SignOutButton } from "@clerk/nextjs";
import { QueueContentSkeleton } from "@/components/skeletons";
import StaffQueue from "../staff-queue";
import styles from "@/components/prototype.module.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { listStaffRequests } from "@/lib/list-staff-requests";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";
import { parseStaffRequestQuery, staffRequestHref } from "@/lib/staff-request-query";
import { getStatusCounts } from "@/lib/status-dashboard";
import StatusDashboard from "@/components/status-dashboard";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Staff console" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function StaffContent({ searchParams }: { searchParams: SearchParams }) {
  try { await requireStaff(); }
  catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return <section className={`${styles.panel} ${styles["access-panel"]}`}><h1>Staff access denied</h1><p>This account has not been approved for the operations console.</p><SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={`${styles.button} ${styles.primary}`}>Sign out</button></SignOutButton></section>;
    }
    throw error;
  }
  const parsed = parseStaffRequestQuery(await searchParams);
  const query = parsed.success ? parsed.data : null;
  const [result, counts] = await Promise.all([
    query ? listStaffRequests(query) : Promise.resolve(null),
    getStatusCounts(requireStaff, () => prisma.$queryRaw`SELECT status, count(*)::double precision AS count FROM "Request" GROUP BY status`),
  ]);
  return <><section className={styles["queue-hero"]}><div><p className={styles.eyebrow}><span /> OPERATIONS CONSOLE</p><h1>Service requests</h1><p>Review incoming requests and coordinate each service.</p></div><Link className={`${styles.button} ${styles.lime}`} href="/request">Open intake form <span className={styles["external-arrow"]} aria-hidden="true" /></Link></section>
    <StatusDashboard counts={counts} />
    {query && result ? <StaffQueue key={staffRequestHref(query, query.page)} initialQuery={query} initialPage={result} /> : <section className={styles["queue-panel"]}><div className={styles.empty}><h2>Invalid request filters</h2><p>Reset the filters to view requests.</p><Link className={`${styles.button} ${styles.secondary}`} href="/staff">Clear filters</Link></div></section>}
  </>;
}
export default function StaffPage({ searchParams }: { searchParams: SearchParams }) { return <Suspense fallback={<QueueContentSkeleton />}><StaffContent searchParams={searchParams} /></Suspense>; }
