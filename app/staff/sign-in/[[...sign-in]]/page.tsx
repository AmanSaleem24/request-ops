import type { Metadata } from "next";
import { ClerkFailed, SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import styles from "@/components/prototype.module.css";

export const metadata: Metadata = { title: "Staff sign in" };
async function SignInContent() {
  const { userId } = await auth();
  if (userId) redirect("/staff");
  return <SignIn path="/staff/sign-in" routing="path" forceRedirectUrl="/staff" fallback={<p role="status" className={styles.help}>Loading secure sign in…</p>} />;
}
export default function StaffSignInPage() {
  return <div className={styles["public-page"]}><header className={styles["public-header"]}><Wordmark /><Link href="/request" className={`${styles.button} ${styles.secondary}`}>Public intake <span className={styles["external-arrow"]} aria-hidden="true" /></Link></header><main id="main" className={styles["sign-in-layout"]}><section className={`${styles.panel} ${styles["sign-in-panel"]}`} aria-labelledby="sign-in-heading"><span className={styles["sign-in-icon"]} aria-hidden="true">→</span><p className={styles.eyebrow}>STAFF PORTAL</p><h1 id="sign-in-heading">Staff sign-in</h1><p className={styles.intro}>Sign in with your approved team account to manage service requests.</p><Suspense fallback={<p role="status" className={styles.help}>Loading sign in…</p>}><SignInContent /></Suspense><ClerkFailed><div role="alert" className={styles["error-notice"]}><strong>Sign in is unavailable.</strong><p>Check your connection and try again.</p><form action="/staff/sign-in" method="get"><button type="submit" className={`${styles.button} ${styles.primary}`}>Try again</button></form></div></ClerkFailed><Link href="/" className={styles["back-link"]}>← Back to home</Link></section></main></div>;
}
