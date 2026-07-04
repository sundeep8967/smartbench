import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Hire Short-Term Construction Workers | SmartBench",
  description: "Book skilled construction workers for days or weeks. Cover PTO, weather delays, and project spikes without the overhead of a temp agency.",
  alternates: { canonical: "https://smartbench.com/short-term-construction-workers/" },
  openGraph: {
    title: "Hire Short-Term Construction Workers | SmartBench",
    description: "Book skilled construction workers for days or weeks. Cover PTO, weather delays, and project spikes.",
    url: "https://smartbench.com/short-term-construction-workers/",
    type: "website",
  },
};

const useCases = [
  { cardClass: "card-navy", icon: "beach_access", title: "Covering PTO, Sick Leave, and Family Leave", desc: "Don't lose productivity when your best carpenter takes two weeks off. Book a peer-vetted replacement for the exact duration of the absence, then return them when your person is back." },
  { cardClass: "card-light", icon: "trending_up", title: "Bridging a Project Spike", desc: "Won a bid that needs 20% more labor for the first 3 weeks? Short-term bookings let you scale up for the spike without hiring permanently or paying agency margins." },
  { cardClass: "card-white", icon: "cloud", title: "Weather Delays and Schedule Shifts", desc: "A two-week rain delay on one project means your crew is idle while another project falls behind. Short-term lending keeps your people earning and your peers' projects moving." },
  { cardClass: "card-orange", icon: "person_search", title: "Filling In Between Hires", desc: "Found your next full-time hire but they start in 6 weeks? Bridge the gap with a short-term worker rather than burning out your existing crew." },
];

export default function ShortTermWorkersPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": faqs.map((faq) => ({
              "@type": "Question",
              "name": faq.q,
              "acceptedAnswer": {
                "@type": "Answer",
                "text": faq.a,
              },
            })),
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Hire Short-Term <br /><span>Construction Workers</span></h1>
              <p className="hero-paragraph">
                Need a skilled tradesperson for a few days or a few weeks? SmartBench connects you with
                peer-vetted construction workers available for short-term placements — no agency markup, no permanent hire.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Short-Term Workers</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="SmartBench Marketplace" className="hero-side-img" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-bar">
        <div className="container">
          <div className="trust-bar-grid">
            {[
              { icon: "verified_user", label: "KYB-Verified Companies" },
              { icon: "security", label: "Insurance Required" },
              { icon: "payments", label: "Stripe Escrow Payments" },
              { icon: "gavel", label: "Non-Solicitation Protections" }
            ].map((item) => (
              <div key={item.label} className="trust-bar-item">
                <span className="material-symbols-outlined">{item.icon}</span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <img src="/marketing/roster-screen.png" alt="Bid with Confidence" className="hero-side-img" style={{ maxWidth: "380px" }} />
            </div>
            <div className="hero-right" style={{ display: "block", textAlign: "left" }}>
              <h2 style={{ marginBottom: "24px" }}>Bid with Confidence, Not Caution</h2>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: "24px" }}>
                Short-term labor gaps are one of the main reasons contractors under-bid or decline projects they could win.
              </p>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: 0 }}>
                SmartBench lets you quote for projects knowing you have access to short-term skilled workers
                from peer companies whenever you need them. Cover the spike, deliver the project, keep your core
                team lean.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>How Short-Term Bookings Work</h2>
          </div>
          <div className="horizontal-timeline">
            {[
              { n: 1, title: "Search by Trade & Duration", desc: "Filter by trade, location, certifications, and availability dates to find workers matching your project window." },
              { n: 2, title: "Review & Book", desc: "View worker experience, ratings, and the lending company's insurance docs. Book through secure checkout." },
              { n: 3, title: "Worker Deploys", desc: "The worker arrives at your site for their first day and clocks in via the SmartBench GPS timeclock app." },
              { n: 4, title: "Daily Verification", desc: "Each day the worker submits a timesheet. You verify and approve it. Funds release from escrow at end of booking." },
            ].map((step) => (
              <div key={step.n} className="ht-step">
                <div className="ht-number">{step.n}</div>
                <div className="ht-step-content">
                  <h3>{step.title}</h3>
                  <p>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Why Book Short-Term Workers Through SmartBench?</h2>
          </div>
          <div className="benefit-cards-grid">
            {[
              { cardClass: "card-navy", icon: "speed", title: "On-Site in Hours", desc: "Confirmed workers can deploy the same or next day — no weeks-long agency onboarding." },
              { cardClass: "card-white", icon: "account_balance_wallet", title: "Zero Payroll Burden", desc: "The lending contractor handles all payroll, taxes, and benefits. You get one invoice." },
              { cardClass: "card-orange", icon: "verified_user", title: "No-Show Protection", desc: "If a booked worker no-shows, the lending company is penalized automatically." },
            ].map((card) => (
              <div key={card.title} className={`benefit-card ${card.cardClass}`}>
                <div className="benefit-card-header">
                  <span className="material-symbols-outlined">{card.icon}</span>
                  <h3>{card.title}</h3>
                </div>
                <p>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>When You Need Short-Term Construction Workers</h2>
          </div>
          <div className="use-case-grid">
            {useCases.map((uc) => (
              <div key={uc.title} className={`use-case-card ${uc.cardClass}`}>
                <div className="use-case-header">
                  <span className="material-symbols-outlined">{uc.icon}</span>
                  <h3>{uc.title}</h3>
                </div>
                <p>{uc.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="faq-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Frequently Asked Questions</h2>
          </div>
          <div className="faq-list">
            {faqs.map((faq, i) => (
              <div key={i} className="faq-item">
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="final-cta-section bg-navy" style={{ position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.15) 1px, transparent 0)", backgroundSize: "24px 24px", opacity: 0.2, pointerEvents: "none" }} />
        <div className="container" style={{ position: "relative", zIndex: 10, textAlign: "center" }}>
          <h2 style={{ color: "white", fontSize: "2.5rem", marginBottom: "1rem" }}>Ready to Book Short-Term Workers?</h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "1.125rem", marginBottom: "2rem", maxWidth: "600px", margin: "0 auto 2rem" }}>Sign up and start browsing skilled tradespeople available for short-term placements today.</p>
          <a href="/coming-soon" className="btn btn-primary btn-large">Get Started Free</a>
        </div>
      </section>

      <Footer />
    </>
  );
}
