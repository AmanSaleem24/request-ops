"use client";
import { StaffHeader } from "@/components/staff-ui";
import styles from "@/components/prototype.module.css";
export default function StaffError({ reset }: { error: Error; reset: () => void }) { return <><StaffHeader /><main id="main" className={styles["access-wrap"]}><section className={`${styles.panel} ${styles["access-panel"]}`} role="alert"><h1>Unable to load requests</h1><p>Please try again.</p><button type="button" onClick={reset} className={`${styles.button} ${styles.primary}`}>Try again</button></section></main></>; }
