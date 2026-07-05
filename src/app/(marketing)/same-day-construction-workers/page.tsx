import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Hire Same-Day Construction Workers | SmartBench",
  description: "Someone called in sick? Need extra hands right now? Fill the gap in hours, not days. Hire same-day workers from local peer companies in just a couple clicks.",
  alternates: { canonical: "https://smartbench.com/same-day-construction-workers/" },
  openGraph: {
    title: "Hire Same-Day Construction Workers | SmartBench",
    description: "Fill the gap in hours, not days. Hire same-day workers from local peer companies.",
    url: "https://smartbench.com/same-day-construction-workers/",
    type: "website",
  },
};

const trades = ["Masonry","Carpentry","Flooring","HVAC","Plumbing","Electrical","Concrete","Roofing","Drywall","Painting","Insulation","Siding"];

const trustCards = [
  { icon: "shield", title: "Insurance Verification", desc: "KYB-verified companies. See insurance documents before booking a worker." },
  { icon: "gavel", title: "Non-Solicitation", desc: "Made a part of every booking to protect your workforce from poaching." },
  { icon: "payments", title: "Secure Payments", desc: "Stripe secure payments with escrow to protect both sides." },
  { icon: "location_on", title: "GPS & Timeclock", desc: "Workers clock in and out with GPS tracking via our mobile app." },
  { icon: "star", title: "Rating System", desc: "Transparent performance and skill reviews after each job." },
  { icon: "schedule", title: "Trial Period", desc: "Cancel within 4 hours if the worker doesn't meet expectations." },
  { icon: "badge", title: "Licenses & Certifications", desc: "All relevant documents are provided during checkout." },
  { icon: "visibility_off", title: "Privacy", desc: "Company names are blurred until checkout." },
];

const useCases = [
  { cardClass: "card-navy", icon: "emergency", title: "Emergency Call-Outs & Sudden No-Shows", desc: "When a worker calls in sick the morning of a concrete pour, there's no time to call agencies. SmartBench connects you to available tradespeople who can be on-site within the hour." },
  { cardClass: "card-light", icon: "trending_up", title: "Project Pull-Aheads", desc: "When a client calls wanting to move the project start up by a week, you need people fast. Same-day bookings let you scale up immediately without scrambling." },
  { cardClass: "card-white", icon: "manage_search", title: "Last-Minute Scope Changes", desc: "Scope changes don't come with advanced notice. When your client adds a floor to the project on a Tuesday, you need extra hands by Wednesday." },
  { cardClass: "card-orange", icon: "person_off", title: "Covering Unexpected Absences", desc: "One absent crew member can hold up an entire team. Same-day staffing plugs the gap so the rest of your crew doesn't lose productivity." },
];

const policies = [
  { icon: "cancel", title: "No-Show Protection", desc: "If the booked worker no-shows, the lending company owes you a penalty fee. Automatically enforced by contract." },
  { icon: "receipt_long", title: "Timesheet Disputes", desc: "Disagree on hours? Funds freeze in escrow. Both parties negotiate with GPS evidence. We execute the settlement." },
];

export default function SameDayWorkersPage() {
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
              <h1>Hire Same-Day <br /><span>Construction Workers</span></h1>
              <p className="hero-paragraph">
                Someone called in sick? Need extra hands right now? Fill the gap in hours, not days.
                Hire same-day workers from local peer companies in just a couple clicks, and get them
                to your job in as little as an hour.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Get Started</a>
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
              <img src="/marketing/roster-screen.png" alt="When You Need Hands On-Site NOW" className="hero-side-img" style={{ maxWidth: "380px" }} />
            </div>
            <div className="hero-right" style={{ display: "block", textAlign: "left" }}>
              <h2 style={{ marginBottom: "24px" }}>When You Need Hands On-Site NOW</h2>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: "24px" }}>Construction is unpredictable. A sick call, a no-show, or an unexpected scope change can derail your schedule.</p>
              <p className="lead-text" style={{ marginLeft: 0, marginBottom: 0 }}>SmartBench is not a temp agency. We are a peer-to-peer B2B labor marketplace. When you need same-day construction workers, we connect you with actively employed professionals from local peer contractors who have unexpected downtime. You get real skilled pros on your site in as little as one hour.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>How Same-Day Bookings Work</h2>
            <p className="lead-text">
              You borrow skilled, currently employed W-2 workers from local contractors who have a temporary gap and get them on-site in as little as 1 hour.
            </p>
          </div>
          <div className="horizontal-timeline">
            {[
              { n: 1, title: "Search the Marketplace", desc: "Browse workers by trade, job title, or certifications. See experience, ratings, and hourly rates in real time." },
              { n: 2, title: "Transparent Checkout", desc: "Review the lending company's insurance documents, licenses, and certifications before you commit." },
              { n: 3, title: "Instant Deployment", desc: "The worker is notified, confirms acceptance, and deploys. They clock in using our GPS-tracked mobile app." },
              { n: 4, title: "Approve & Release", desc: "After the shift ends, you have 4 hours to verify their timesheet. Approve it and funds release from escrow." },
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
            <h2>Why Book Same-Day Construction Workers With SmartBench?</h2>
            <p className="lead-text">When you need someone today, every hour counts. SmartBench was built for the realities of construction where a single no-show can derail your entire week.</p>
          </div>
          <div className="benefit-cards-grid">
            {[
              { cardClass: "card-navy", icon: "speed", title: "On-Site in Hours", desc: "Browse, book, and have a qualified worker on your job site in as little as one hour." },
              { cardClass: "card-white", icon: "account_balance_wallet", title: "Zero Payroll Burden", desc: "The lending contractor handles all payroll, taxes, and benefits. You get a single invoice." },
              { cardClass: "card-orange", icon: "verified_user", title: "No-Show Protection", desc: "If a booked worker doesn't show, the lending company pays a no-show penalty — automatically enforced." },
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
            <h2>Fill Your Shifts With Same-Day Construction Workers Across 30 Trades</h2>
          </div>
          <div className="trade-pills">
            {trades.map((trade) => (
              <div key={trade} className="trade-pill">{trade}</div>
            ))}
          </div>
          <div style={{ textAlign: "center", marginTop: "2rem" }}>
            <a href="/skilled-trades" className="btn btn-primary">All Skilled Trades →</a>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Every Same-Day Booking Is Protected</h2>
          </div>
          <div className="feature-grid-compact">
            {trustCards.map((card) => (
              <div key={card.title} className="feature-card-compact">
                <div className="feature-card-compact-header">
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
            <h2>When You Need Same-Day Construction Workers</h2>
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

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Cancellation &amp; Dispute Policies for Same-Day Bookings</h2>
          </div>
          <div className="problem-cards-grid">
            {policies.map((p) => (
              <div key={p.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "1rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "36px", color: "var(--primary-color)" }}>{p.icon}</span>
                  <h3 style={{ margin: 0, color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif" }}>{p.title}</h3>
                </div>
                <p style={{ margin: 0, color: "var(--text-light)", lineHeight: 1.6 }}>{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="faq-section">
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
          <h2 style={{ color: "white", fontSize: "2.5rem", marginBottom: "1rem" }}>Ready to Find Same-Day Workers?</h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "1.125rem", marginBottom: "2rem", maxWidth: "600px", margin: "0 auto 2rem" }}>
            Sign up for free and start accessing local, vetted construction workers available today.
          </p>
          <a href="/coming-soon" className="btn btn-primary btn-large">Get Started Free</a>
        </div>
      </section>

      <Footer />
    </>
  );
}
