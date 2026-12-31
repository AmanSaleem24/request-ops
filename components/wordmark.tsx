import Link from "next/link";
import styles from "./prototype.module.css";

export function Wordmark({ href = "/" }: { href?: string }) {
  return <Link href={href} className={styles.brand} aria-label="ServOps"><span className={styles["brand-mark"]} aria-hidden="true"><i /><i /><i /></span><span>ServOps<span className={styles["brand-dot"]}>.</span></span></Link>;
}
