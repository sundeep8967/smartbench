import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Hire Long-Term Construction Workers | SmartBench",
  description: "Secure skilled construction workers for months at a time. Maximum schedule stability with recall rights — available from verified peer contractors.",
  alternates: { canonical: "https://smartbench.com/long-term-construction-workers/" },
  openGraph: {
    title: "Hire Long-Term Construction Workers | SmartBench",
    description: "Secure skilled construction workers for months at a time. Maximum schedule stability.",
    url: "https://smartbench.com/long-term-construction-workers/",
    type: "website",
  },
};

const useCases = [
  { cardClass: "card-navy", icon: "beach_access", title: "Covering Extended Leave", desc: "A senior electrician on 3 months of medical leave doesn't have to mean a project stalls. Book a peer-vetted replacement for the full duration, then bring your person back when they're ready." },
  { cardClass: "card-light", icon: "trending_up", title: "Scaling Up for Larger Projects", desc: "You won a job 30% larger than your current capacity. Long-term bookings let you add the headcount you need for the duration of that project without permanently expanding your payroll." },
  { cardClass: "card-white", icon: "engineering", title: "Schedule Shifts", desc: "When a project start gets pushed 2 months and you lose a long-term employee to a competitor, long-term lending fills the gap until your next full-time hire is onboarded." },
  { cardClass: "card-orange", icon: "handshake", title: "Bid with Confidence, Not Caution", desc: "Stop leaving projects on the table because you're not sure you can staff them. Long-term bookings give you the labor certainty to bid bigger." },
];

export default function LongTermWorkersPage() {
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
              <h1>Hire Long-Term <br /><span>Construction Workers</span></h1>
              <p className="hero-paragraph">
                Secure skilled tradespeople for weeks or months at a time. Long-term bookings through SmartBench
                give you the workforce stability of a full-time hire with the flexibility of a contractor — plus
                recall rights so the lender can get their worker back when they need them.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Long-Term Workers</a>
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
              <img src="/marketing/roster-screen.png" alt="Long Term Workers" className="hero-side-img" style={{ maxWidth: "380px" }} />
            </div>
            <div className="hero-right" style={{ display: "block", textAlign: "left" }}>
              <h2 style={{ marginBottom: "24px" }}>In-Demand Workers. True Flexibility. Recall Rights.</h2>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: "24px" }}>
                Long-term bookings are the most stable form of labor sharing on SmartBench. You get a skilled
                worker who integrates fully with your crew for the life of the project.
              </p>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: 0 }}>
                The lending contractor retains the employment relationship — they handle payroll and benefits.
                You handle daily supervision. And when their project needs the worker back, a defined recall
                notice period protects both sides.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>How Long-Term Bookings Work</h2>
          </div>
          <div className="horizontal-timeline">
            {[
              { n: 1, title: "Search by Trade & Duration", desc: "Filter the marketplace by trade, certifications, location, and your required project window." },
              { n: 2, title: "Review Terms & Book", desc: "Review worker experience, insurance, recall terms, and hourly rate. Book through secure checkout." },
              { n: 3, title: "Worker Integrates", desc: "The worker reports to your site and clocks in daily via the SmartBench GPS timeclock app." },
              { n: 4, title: "Weekly Payouts", desc: "Timesheets are submitted and approved weekly. Funds release from escrow to the lender on a defined schedule." },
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
            <h2>Why Book Long-Term Workers Through SmartBench?</h2>
          </div>
          <div className="benefit-cards-grid">
            {[
              { cardClass: "card-navy", icon: "groups", title: "In-Demand Workers", desc: "Access highly skilled, actively employed professionals who are available for extended placements." },
              { cardClass: "card-white", icon: "tune", title: "True Flexibility", desc: "Scale your team up for a project without permanently expanding your payroll. Wind down when the project ends." },
              { cardClass: "card-orange", icon: "keyboard_return", title: "Recall Rights", desc: "The lending contractor can recall their worker with proper notice — a fair deal for everyone." },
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
            <h2>When You Need Long-Term Construction Workers</h2>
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
          <h2 style={{ color: "white", fontSize: "2.5rem", marginBottom: "1rem" }}>Ready to Secure Long-Term Workers?</h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "1.125rem", marginBottom: "2rem", maxWidth: "600px", margin: "0 auto 2rem" }}>Browse peer-vetted tradespeople available for extended placements and bid your next project with confidence.</p>
          <a href="/coming-soon" className="btn btn-primary btn-large">Get Started Free</a>
        </div>
      </section>

      <Footer />
    </>
  );
}
