"use client";
import Link from "next/link";
import styles from "@/components/prototype.module.css";
export default function RequestError({ reset }: { error: Error; reset: () => void }) { return <section className={`${styles.panel} ${styles["access-panel"]}`} role="alert"><h1>Unable to load request</h1><p>Please try again.</p><div className={styles["error-actions"]}><button type="button" onClick={reset} className={`${styles.button} ${styles.primary}`}>Try again</button><Link href="/staff" className={`${styles.button} ${styles.secondary}`}>Back to requests</Link></div></section>; }
