import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { Wordmark } from "@/components/wordmark";
import styles from "@/components/prototype.module.css";
import RequestForm from "./request-form";

export const metadata: Metadata = { title: "Request a service", description: "Tell us what you need and our operations team will follow up." };

async function IntakeHeader() {
  const { userId } = await auth();
  return <header className={styles["public-header"]}><Wordmark /><Link className={`${styles.button} ${styles.secondary}`} href={userId ? "/staff" : "/staff/sign-in"}>{userId ? "Staff dashboard" : "Staff portal"} <span className={styles["external-arrow"]} aria-hidden="true" /></Link></header>;
}
export default function RequestPage() {
  return <div className={`${styles["public-page"]} ${styles["intake-page"]}`}><Suspense fallback={<header className={styles["public-header"]}><Wordmark /></header>}><IntakeHeader /></Suspense><RequestForm /></div>;
}
