import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { requireStaff } from "@/lib/require-staff";
import styles from "./site-chrome.module.css";
import { Wordmark } from "./wordmark";

export async function PublicNav() {
  const { userId } = await auth();
  let isStaff = false;
  if (userId) {
    try { await requireStaff(); isStaff = true; } catch { /* Unapproved users get the sign-in destination. */ }
  }
  const staffHref = userId ? "/staff" : "/staff/sign-in";
  const staffLabel = isStaff ? "Staff Dashboard" : "Staff Portal";
  return <PublicNavShell staffHref={staffHref} staffLabel={staffLabel} />;
}

export function PublicNavFallback() {
  return <PublicNavShell staffHref="/staff/sign-in" staffLabel="Staff Portal" />;
}

function PublicNavShell({ staffHref, staffLabel }: { staffHref: string; staffLabel: string }) {
  return <header className={styles.header}><div className={styles.headerInner}>
    <Wordmark />
    <nav className={styles.desktopNav} aria-label="Public navigation">
      <Link href="/">Home</Link>
      <Link href="/request">Request Service</Link>
      <Link className={styles.staffLink} href={staffHref}>{staffLabel}<span aria-hidden="true">↗</span></Link>
    </nav>
    <details className={styles.mobileNav}>
      <summary>Menu <span className={styles.menuGlyph} aria-hidden="true"><i /><i /></span></summary>
      <nav aria-label="Mobile navigation">
        <Link href="/">Home</Link>
        <Link href="/request">Request Service</Link>
        <Link className={styles.staffLink} href={staffHref}>{staffLabel}<span aria-hidden="true">↗</span></Link>
      </nav>
    </details>
  </div></header>;
}

export function PublicFooter() {
  return <footer className={styles.footer}><div className={styles.footerInner}><div><Wordmark /><p>Service requests, handled with care.</p></div><nav aria-label="Footer navigation"><Link href="/">Home</Link><Link href="/request">Request Service</Link><Link href="/staff/sign-in">Staff Portal</Link></nav><small>© ServOps. All rights reserved.</small></div></footer>;
}
