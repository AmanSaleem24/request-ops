"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./prototype.module.css";

export function StaffNav() {
  const pathname = usePathname();
  const isQueue = pathname === "/staff";
  return <nav aria-label="Staff sections"><Link href="/staff" className={isQueue ? styles["nav-current"] : undefined} aria-current={isQueue ? "page" : undefined}><span aria-hidden="true">▤</span> Requests</Link><Link href="/request"><span className={styles["external-arrow"]} aria-hidden="true" /> Public intake</Link></nav>;
}

export function StaffBreadcrumb() {
  const pathname = usePathname();
  return <div className={styles.breadcrumb}>Workspace <span aria-hidden="true">/</span> <strong>{pathname.startsWith("/staff/requests/") ? "Request details" : "Requests"}</strong></div>;
}

export function StaffDetailBackLink() {
  const pathname = usePathname();
  if (!pathname.startsWith("/staff/requests/")) return null;
  return <Link href="/staff" className={`${styles.button} ${styles.secondary} ${styles["header-back-link"]}`}>← Back to requests</Link>;
}
