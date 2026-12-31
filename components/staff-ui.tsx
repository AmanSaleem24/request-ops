import type { ReactNode } from "react";
import { SignOutButton } from "@clerk/nextjs";
import { Wordmark } from "./wordmark";
import { StaffNav, StaffBreadcrumb, StaffDetailBackLink } from "./staff-location";
import styles from "./prototype.module.css";

export function StatusBadge({ status }: { status: string }) {
  const tone = status.toLowerCase();
  const className = [styles.pill, styles[tone] ?? styles.closed].join(" ");
  return <span className={className}><i aria-hidden="true" />{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export function StaffWorkspace({ email, children }: { email: string; children: ReactNode }) {
  const initials = email.slice(0, 2).toUpperCase();
  return <div className={styles.workspace}>
    <aside className={styles.sidebar} aria-label="Staff navigation">
      <Wordmark href="/staff" />
      <p className={styles["nav-caption"]}>WORKSPACE</p>
      <StaffNav />
      <div className={styles["sidebar-footer"]}><div className={styles["staff-profile"]}><span className={styles["staff-avatar"]} aria-hidden="true">{initials}</span><span className={styles["profile-copy"]}>{email}<small>Staff account</small></span></div><SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={styles["sidebar-signout"]}>Sign out</button></SignOutButton></div>
    </aside>
    <div className={styles["workspace-body"]}><header className={styles["workspace-header"]}><StaffBreadcrumb /><div className={styles["header-actions"]}><StaffDetailBackLink /><span className={styles["header-account"]}>{email}</span><SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={styles["header-signout"]}>Sign out</button></SignOutButton></div></header><main id="main" className={styles["workspace-main"]}>{children}</main></div>
  </div>;
}

// Used by protected error and not-found boundaries outside the workspace shell.
export function StaffHeader({ email }: { email?: string }) {
  return <header className={styles["workspace-header"]}><Wordmark href="/staff" />{email && <span className={styles["header-account"]}>{email}</span>}</header>;
}
