import Link from "next/link";
import styles from "@/components/prototype.module.css";
export default function RequestNotFound() { return <section className={`${styles.panel} ${styles["access-panel"]}`}><h1>Request not found</h1><p>The request ID is invalid or the request no longer exists.</p><Link href="/staff" className={`${styles.button} ${styles.secondary}`}>Back to requests</Link></section>; }
