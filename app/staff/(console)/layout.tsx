import type { ReactNode } from "react";
import { Suspense } from "react";
import { SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { StaffHeader, StaffWorkspace } from "@/components/staff-ui";
import { StaffQueueSkeleton } from "@/components/skeletons";
import styles from "@/components/prototype.module.css";
import { requireStaff } from "@/lib/require-staff";
import { StaffAuthorizationError } from "@/lib/staff-authorization";

async function ProtectedConsole({ children }: { children: ReactNode }) {
  let staff;
  try {
    staff = await requireStaff();
  } catch (error) {
    if (error instanceof StaffAuthorizationError) {
      if (error.status === 401) redirect("/staff/sign-in");
      return <><StaffHeader /><main id="main" className={styles["access-wrap"]}><section className={`${styles.panel} ${styles["access-panel"]}`}><h1>Staff access denied</h1><p>This account has not been approved for the operations console.</p><SignOutButton redirectUrl="/staff/sign-in"><button type="button" className={`${styles.button} ${styles.primary}`}>Sign out</button></SignOutButton></section></main></>;
    }
    throw error;
  }
  return <StaffWorkspace email={staff.email}>{children}</StaffWorkspace>;
}

export default function StaffConsoleLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<StaffQueueSkeleton />}><ProtectedConsole>{children}</ProtectedConsole></Suspense>;
}
