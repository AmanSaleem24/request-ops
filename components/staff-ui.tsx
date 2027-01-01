import type { ReactNode } from "react";
import { Wordmark } from "./wordmark";
import { StaffWorkspaceShell } from "./staff-workspace-shell";
import styles from "./prototype.module.css";

export function StatusBadge({ status }: { status: string }) {
  const tone = status.toLowerCase();
  const className = [styles.pill, styles[tone] ?? styles.closed].join(" ");
  return <span className={className}><i aria-hidden="true" />{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}

export function StaffWorkspace({ email, children }: { email: string; children: ReactNode }) {
  return <StaffWorkspaceShell email={email}>{children}</StaffWorkspaceShell>;
}

// Used by protected error and not-found boundaries outside the workspace shell.
export function StaffHeader({ email }: { email?: string }) {
  return <header className={styles["workspace-header"]}><Wordmark href="/staff" />{email && <span className={styles["header-account"]}>{email}</span>}</header>;
}
