import Link from "next/link";
import { dashboardStatuses, statusCardHref } from "@/lib/status-dashboard";
import type { RequestStatus } from "@/generated/prisma/enums";
import styles from "@/components/prototype.module.css";

export default function StatusDashboard({ counts }: { counts: Record<RequestStatus, number> }) {
  return <section className={styles["status-dashboard"]} aria-label="Requests by status">
    {dashboardStatuses.map((status) => <Link key={status} href={statusCardHref(status)} className={styles["status-card"]}>
      <span className={styles["status-card-label"]}><i data-status={status} aria-hidden="true" />{status === "NEW" ? "New" : status === "CONTACTED" ? "Contacted" : status === "MATCHED" ? "Matched" : "Closed"}</span>
      <strong>{counts[status].toLocaleString("en-IN")}</strong>
      <span className={styles["status-card-link"]}>View requests <span aria-hidden="true">→</span></span>
    </Link>)}
  </section>;
}
