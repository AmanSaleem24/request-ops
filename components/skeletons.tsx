import { Wordmark } from "./wordmark";
import styles from "./skeletons.module.css";

type LineProps = { width?: string; height?: string; className?: string };
export function SkeletonLine({ width = "100%", height = "14px", className = "" }: LineProps) {
  return <span className={`${styles.line} ${className}`} style={{ width, height }} aria-hidden="true" />;
}

export function QueueRowsSkeleton() {
  return <div className={styles.queueRows} role="status" aria-label="Loading requests"><span className={styles.srOnly}>Loading requests…</span><div className={styles.tableHead} aria-hidden="true" />{Array.from({ length: 6 }, (_, index) => <div className={styles.queueRow} key={index}><span className={styles.avatar} /><div className={styles.rowText}><SkeletonLine width="70%" /><SkeletonLine width="48%" height="10px" /></div><SkeletonLine width="75%" /><SkeletonLine width="72%" /><SkeletonLine width="64px" height="22px" /><SkeletonLine width="75%" /></div>)}</div>;
}

export function StaffShellSkeleton({ children }: { children: React.ReactNode }) {
  return <div className={styles.staffShell} role="status" aria-label="Loading staff console"><aside className={styles.sidebar}><Wordmark href="/staff" /><div className={styles.sidebarLines}><SkeletonLine width="70%" /><SkeletonLine width="85%" height="38px" /><SkeletonLine width="75%" height="38px" /></div></aside><div className={styles.staffBody}><header className={styles.staffHeader}><SkeletonLine width="150px" /></header><main className={styles.staffMain}>{children}</main></div></div>;
}

export function QueueContentSkeleton() {
  return <div role="status" aria-label="Loading staff requests"><div className={styles.hero}><SkeletonLine width="130px" height="10px" /><SkeletonLine width="min(360px, 80%)" height="40px" /><SkeletonLine width="min(440px, 90%)" /></div><section className={styles.panel}><div className={styles.tabs}><SkeletonLine width="75%" height="18px" /></div><div className={styles.filters}><SkeletonLine height="42px" /><SkeletonLine height="42px" /><SkeletonLine height="42px" /></div><QueueRowsSkeleton /></section></div>;
}

export function StaffQueueSkeleton() {
  return <StaffShellSkeleton><QueueContentSkeleton /></StaffShellSkeleton>;
}

export function DetailContentSkeleton() {
  return <div className={styles.detailContent} role="status" aria-label="Loading request details">
    <SkeletonLine width="150px" height="18px" className={styles.detailBackLine} />
    <section className={styles.detailHeader}><div className={styles.detailBand}><span className={styles.avatar} /><div className={styles.rowText}><SkeletonLine width="120px" height="12px" /><SkeletonLine width="220px" height="34px" /></div></div><div className={styles.detailFacts}>{Array.from({ length: 6 }, (_, i) => <div key={i}><SkeletonLine width="60px" height="10px" /><SkeletonLine width="80%" /></div>)}</div></section>
    <div className={styles.detailGrid}>
      <section className={styles.panel}><div className={styles.manageSkeletonHeader}><SkeletonLine width="160px" height="25px" /><SkeletonLine width="90px" height="25px" /></div><div className={styles.manageSkeletonStep}><SkeletonLine width="80px" height="10px" /><SkeletonLine width="min(380px, 80%)" height="27px" /><SkeletonLine width="min(480px, 90%)" /></div><div className={styles.manageSkeletonActions}><SkeletonLine height="52px" /><SkeletonLine width="200px" height="52px" /></div><div className={styles.manageSkeletonStatus}><SkeletonLine width="220px" height="18px" /><SkeletonLine width="170px" height="44px" /></div></section>
      <section className={styles.panel}><SkeletonLine width="150px" height="24px" />{Array.from({ length: 3 }, (_, i) => <div className={styles.activityLine} key={i}><span className={styles.dot} /><span className={styles.avatar} /><div className={styles.rowText}><SkeletonLine width="45%" /><SkeletonLine width="85%" height="11px" /></div></div>)}</section>
    </div>
  </div>;
}

export function PublicFormSkeleton() {
  return <div className={styles.publicShell} role="status" aria-label="Loading request form"><header className={styles.publicHeader}><Wordmark /><SkeletonLine width="120px" height="40px" /></header><main className={styles.formGrid}><aside className={styles.formAside}><SkeletonLine width="115px" height="12px" /><SkeletonLine width="80%" height="70px" /><SkeletonLine width="70%" /></aside><section className={styles.formPanel}><SkeletonLine width="65%" height="36px" /><SkeletonLine width="82%" /><div className={styles.formFields}>{Array.from({ length: 8 }, (_, i) => <div key={i}><SkeletonLine width="45%" height="12px" /><SkeletonLine height="42px" /></div>)}</div></section></main></div>;
}

export function SignInSkeleton() {
  return <div className={styles.publicShell} role="status" aria-label="Loading sign in"><header className={styles.publicHeader}><Wordmark /></header><main className={styles.signInWrap}><section className={styles.signInPanel}><SkeletonLine width="43px" height="43px" /><SkeletonLine width="110px" height="12px" /><SkeletonLine width="220px" height="40px" /><SkeletonLine width="90%" /><SkeletonLine width="100%" height="42px" /><SkeletonLine width="100%" height="42px" /></section></main></div>;
}

export function HomeSkeleton() {
  return <div className={styles.publicShell} role="status" aria-label="Loading homepage"><header className={styles.publicHeader}><Wordmark /></header><main><div className={styles.homeHero}><div className={styles.rowText}><SkeletonLine width="120px" height="12px" /><SkeletonLine width="min(600px, 90%)" height="60px" /><SkeletonLine width="min(500px, 90%)" height="20px" /><SkeletonLine width="180px" height="44px" /></div></div><div className={styles.homeCards}>{Array.from({ length: 4 }, (_, i) => <div className={styles.panel} key={i}><SkeletonLine width="42px" height="42px" /><SkeletonLine width="65%" height="22px" /><SkeletonLine width="90%" /></div>)}</div></main></div>;
}
