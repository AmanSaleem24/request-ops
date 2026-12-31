import Link from "next/link";
import { Suspense } from "react";
import { PublicFooter, PublicNav, PublicNavFallback } from "@/components/public-nav";
import styles from "./home.module.css";

const services = [
  { title: "Plumbing", description: "Leaks, fixtures, and water systems that need attention.", icon: <><path d="M12 2.5C9 7 5.5 10.4 5.5 14.2a6.5 6.5 0 0 0 13 0C18.5 10.4 15 7 12 2.5Z"/><path d="M9 14.5a3 3 0 0 0 3 3"/></> },
  { title: "Electrical", description: "Support for wiring, fittings, and electrical issues.", icon: <path d="m13.5 2-9 12h7l-1 8 9-12h-7l1-8Z"/> },
  { title: "Cleaning", description: "A fresh start for the spaces you use every day.", icon: <><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z"/><path d="m19 17 .6 1.4L21 19l-1.4.6L19 21l-.6-1.4L17 19l1.4-.6L19 17Z"/></> },
  { title: "AC Repair", description: "Help getting your air conditioning back on track.", icon: <><rect x="2.5" y="5" width="19" height="11" rx="2"/><path d="M7 9h10M7 12h6M8 20c0-1.4 1-1.7 1-3M12 20c0-1.4 1-1.7 1-3M16 20c0-1.4 1-1.7 1-3"/></> },
];

const stages = [
  { number: "01", title: "Request submitted", description: "Tell us what needs attention and when works for you." },
  { number: "02", title: "Team contacts customer", description: "Our team reviews the details and follows up by phone." },
  { number: "03", title: "Provider assigned", description: "We coordinate the work with a suitable service provider." },
  { number: "04", title: "Request completed", description: "Your request is tracked through completion." },
];

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true">{diagonal ? "↗" : "→"}</span>;
}

export default function Home() {
  return <>
    <Suspense fallback={<PublicNavFallback />}><PublicNav /></Suspense>
    <main>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.container}>
          <div className={styles.heroEyebrow}><span className={styles.liveDot}/> SERVICE REQUESTS, SIMPLIFIED <span className={styles.heroEyebrowLine}/><span>YOUR SPACE, TAKEN CARE OF</span></div>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <h1 id="hero-title">Good help<br/>starts with<br/><em>a clear path.</em></h1>
              <p>One place to ask for help. A real team to review your request, contact you, and coordinate what happens next.</p>
              <div className={styles.heroActions}><Link className={styles.buttonLime} href="/request">Request a service <Arrow diagonal/></Link><Link className={styles.heroTextLink} href="#how-it-works">See how it works <span aria-hidden="true">↓</span></Link></div>
            </div>
            <div className={styles.heroVisual} role="img" aria-label="Illustration of a service request moving from submission through coordination to completion">
              <div className={styles.visualTop}><span>THE SERVOPS ROUTE</span><span>REQUEST → RESOLUTION</span></div>
              <div className={styles.routeRail} aria-hidden="true"><span/><span/><span/><span/></div>
              <div className={styles.requestCard}>
                <div className={styles.cardMeta}><span className={styles.miniMark}>S<span>.</span></span><span>NEW SERVICE REQUEST</span><span className={styles.cardDots}>•••</span></div>
                <div className={styles.requestCardBody}><span className={styles.ticketSymbol}>✳</span><div><small>WHAT NEEDS ATTENTION</small><strong>AC repair</strong><span>Request received</span></div></div>
                <div className={styles.requestCardFooter}><span className={styles.cardTinyDot}/> DETAILS SHARED WITH SERVOPS <span>01 / 04</span></div>
              </div>
              <div className={styles.coordinationCard}><span className={styles.coordIcon}><span/><span/><span/></span><div><small>THE NEXT STEP</small><strong>We coordinate the work.</strong><span>From your first request to the final update.</span></div><span className={styles.coordArrow}>↗</span></div>
              <div className={styles.resolvedBadge}><span>✓</span><div><small>THE DESTINATION</small><strong>Request completed</strong></div></div>
              <div className={styles.visualBottom}><span>ONE CONNECTED PROCESS</span><span>↗</span></div>
            </div>
          </div>
          <div className={styles.heroFoot}><span><span className={styles.footCross}>✳</span> Thoughtful coordination at every step</span><span>01 — 04 / THE SERVICE JOURNEY</span></div>
        </div>
      </section>

      <section className={styles.services} id="services" aria-labelledby="services-title">
        <div className={styles.container}>
          <div className={styles.sectionLabel}><span>01 / SERVICES</span><span className={styles.labelLine}/><span>WHAT WE CAN HELP WITH</span></div>
          <div className={styles.sectionIntro}><h2 id="services-title">Whatever needs<br/><em>attention.</em></h2><p>Pick the service that fits your space. We&apos;ll help move your request forward from there.</p></div>
          <div className={styles.serviceGrid}>{services.map((service, index) => <article className={styles.serviceCard} key={service.title}>
            <div className={styles.serviceCardTop}><span>0{index + 1} / 04</span><span className={styles.serviceIcon}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{service.icon}</svg></span></div>
            <div><h3>{service.title}</h3><p>{service.description}</p></div>
            <span className={styles.cardRoute} aria-hidden="true"><span/></span>
          </article>)}</div>
          <div className={styles.servicesFoot}><span>Not sure which service fits?</span><Link href="/request">Tell us what you need <Arrow diagonal/></Link></div>
        </div>
      </section>

      <section className={styles.process} id="how-it-works" aria-labelledby="process-title">
        <div className={styles.container}>
          <div className={styles.sectionLabel}><span>02 / HOW IT WORKS</span><span className={styles.labelLine}/><span>FROM ASK TO DONE</span></div>
          <div className={styles.processIntro}><h2 id="process-title">A smoother way<br/>to <em>get it done.</em></h2><p>One request sets the whole process in motion. Here&apos;s what happens after you reach out.</p></div>
          <ol className={styles.processGrid}>{stages.map((stage) => <li className={styles.processStep} key={stage.number}><span className={styles.processNode}>{stage.number}</span><div><h3>{stage.title}</h3><p>{stage.description}</p></div></li>)}</ol>
        </div>
      </section>

      <section className={styles.finalCta} aria-labelledby="cta-title"><div className={styles.container}>
        <div className={styles.ctaTop}><span>03 / YOUR NEXT STEP</span><span>READY WHEN YOU ARE <Arrow diagonal/></span></div>
        <div className={styles.ctaBody}><div><h2 id="cta-title">Let&apos;s get it<br/><em>moving.</em></h2><p>Tell us what needs attention. We&apos;ll take care of the coordination.</p></div><Link className={styles.ctaButton} href="/request">Request a service <Arrow diagonal/></Link></div>
        <div className={styles.ctaTrack} aria-hidden="true"><span/><span/><span/><span/></div>
      </div></section>
    </main>
    <PublicFooter />
  </>;
}
