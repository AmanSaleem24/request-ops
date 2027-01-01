import type { Metadata } from "next";
import { ClerkFailed, SignIn } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import styles from "./sign-in.module.css";

export const metadata: Metadata = { title: "Staff sign in" };

function ServiceChecklistIllustration() {
  return (
    <svg className={styles.illustration} viewBox="0 0 430 320" fill="none" aria-hidden="true" focusable="false">
      <ellipse cx="216" cy="294" rx="190" ry="18" fill="#08291f" opacity=".45" />
      <g transform="translate(345 215)">
        {Array.from({ length: 10 }, (_, index) => (
          <rect key={index} x="-10" y="-65" width="20" height="30" rx="5" fill="#bfe86b" transform={`rotate(${index * 36})`} />
        ))}
        <circle r="52" fill="#bfe86b" />
        <circle r="24" fill="#0b4834" />
      </g>
      <g transform="rotate(-9 190 150)">
        <rect x="36" y="42" width="294" height="210" rx="17" fill="#0b2f25" stroke="#8ebaa0" strokeWidth="4" />
        <rect x="47" y="32" width="280" height="202" rx="12" fill="#f8faf2" />
        <rect x="65" y="49" width="244" height="165" rx="8" fill="#eaf2e6" />
        <rect x="82" y="62" width="92" height="7" rx="3.5" fill="#9cb8a0" />
        <rect x="82" y="75" width="139" height="5" rx="2.5" fill="#c2d5c3" />
        {[105, 148, 191].map((cy, index) => (
          <g key={cy}>
            <circle cx="96" cy={cy} r="13" fill="#cfe994" />
            <path d={`M90 ${cy}l4 4 8-9`} stroke="#214838" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="123" y={cy - 9} width={index === 1 ? 135 : 151} height="7" rx="3.5" fill="#b2cbb4" />
            <rect x="123" y={cy + 4} width={index === 2 ? 82 : 112} height="6" rx="3" fill="#d2e0d0" />
          </g>
        ))}
      </g>
      <path d="M67 268L304 244L378 278L132 305L67 268Z" fill="#b7cbbd" stroke="#d6e4d5" strokeWidth="3" />
      <path d="M132 305L378 278L369 290L144 315L132 305Z" fill="#849e8d" />
      <path d="M342 12v17M334 20h17M373 42l-8 12" stroke="#cfe994" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

async function SignInContent() {
  const { userId } = await auth();
  if (userId) redirect("/staff");

  return (
    <SignIn
      path="/staff/sign-in"
      routing="path"
      forceRedirectUrl="/staff"
      appearance={{
        variables: {
          colorPrimary: "#214838",
          colorForeground: "#182922",
          colorMutedForeground: "#56655e",
          colorBorder: "#bdcdbd",
          colorBackground: "#fbfaf6",
          colorInput: "#fff",
          borderRadius: "9px",
          fontFamily: '"DM Sans", "Segoe UI", Arial, sans-serif',
          fontSize: "15px",
        },
        elements: {
          rootBox: styles.clerkRoot,
          cardBox: styles.clerkCardBox,
          card: styles.clerkCard,
          header: styles.clerkHeader,
          formFieldInput: styles.clerkInput,
          formFieldLabel: styles.clerkLabel,
          formButtonPrimary: styles.clerkButton,
          footer: styles.clerkFooter,
        },
      }}
      fallback={<p role="status" className={styles.help}>Loading secure sign in…</p>}
    />
  );
}

export default function StaffSignInPage() {
  return (
    <div className={styles.page}>
      <main id="main" className={styles.layout}>
        <aside className={styles.story} aria-label="Service operations">
          <div className={styles.storyHeader}>
            <Wordmark />
            <Link href="/request" className={styles.mobilePublicLink}>Public intake <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={styles.storyContent}>
            <span className={styles.accent} aria-hidden="true" />
            <p className={styles.storyTitle}>Keep operations<br />running</p>
            <p className={styles.storyDescription}>The service operations hub for staff — manage requests, track work, and keep service delivery on track.</p>
          </div>
          <ServiceChecklistIllustration />
        </aside>
        <div className={styles.rightPanel}>
          <header className={styles.rightHeader}>
            <Link href="/request" className={styles.publicLink}>Public intake <span aria-hidden="true">↗</span></Link>
          </header>
          <section className={styles.formPanel} aria-labelledby="sign-in-heading">
            <div className={styles.formContent}>
              <p className={styles.eyebrow}>STAFF SIGN-IN</p>
              <h1 id="sign-in-heading">Welcome back</h1>
              <Suspense fallback={<p role="status" className={styles.help}>Loading sign in…</p>}>
                <SignInContent />
              </Suspense>
              <ClerkFailed>
                <div role="alert" className={styles.errorNotice}>
                  <strong>Sign in is unavailable.</strong>
                  <p>Check your connection and try again.</p>
                  <form action="/staff/sign-in" method="get"><button type="submit" className={styles.retryButton}>Try again</button></form>
                </div>
              </ClerkFailed>
              <div className={styles.backRow}><Link href="/" className={styles.backLink}>← Back to home</Link></div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
