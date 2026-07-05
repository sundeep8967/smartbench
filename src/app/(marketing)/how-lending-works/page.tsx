import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "How Lending Employees Works | SmartBench",
  description: "Turn idle construction employees into revenue. List your bench on SmartBench and earn money when your workers would otherwise be sitting on your payroll.",
  alternates: { canonical: "https://smartbench.com/how-lending-works/" },
  openGraph: {
    title: "How Lending Employees Works | SmartBench",
    description: "Turn idle construction employees into revenue. List your bench on SmartBench.",
    url: "https://smartbench.com/how-lending-works/",
    type: "website",
  },
};

const steps = [
  { n: 1, title: "Create a Listing", desc: "List your idle worker with their trade, job title, certifications, availability, and your hourly rate. It takes minutes." },
  { n: 2, title: "A Borrower Books", desc: "A vetted peer contractor finds your listing, reviews your company insurance docs and worker credentials, and books through secure checkout." },
  { n: 3, title: "Funds Go to Escrow", desc: "The borrower's payment is processed through Stripe and held in escrow — protecting you from non-payment." },
  { n: 4, title: "Worker Deploys", desc: "Your worker reports to the borrower's job site and clocks in via the SmartBench app with GPS verification." },
  { n: 5, title: "Timesheet & Payout", desc: "Your worker submits their timesheet. Once the borrower approves, funds release from escrow to your account." },
];

const lendingBenefits = [
  { cardClass: "card-navy", title: "Same Day Lending", desc: "Your worker is available today and can be on-site for a borrower within hours. Maximize utilization of idle days.", icon: "schedule" },
  { cardClass: "card-white", title: "Short Term Lending", desc: "List workers for days or weeks when you have a predictable gap. Cover your payroll costs without a layoff.", icon: "calendar_month" },
  { cardClass: "card-orange", title: "Long Term Lending", desc: "Lend for months to fully cover an extended gap. Your worker keeps earning, you retain them for when you need them back.", icon: "work" },
];

const protections = [
  { cardClass: "card-navy", title: "Late Cancellation Penalties", desc: "If a borrower cancels inside the cancellation window, they owe you a penalty — automatically enforced by contract.", icon: "cancel" },
  { cardClass: "card-light", title: "Minimum Billable Hours", desc: "Every booking has a minimum billable floor. Even if the borrower sends your worker home early, you get paid the minimum.", icon: "timer" },
  { cardClass: "card-white", title: "Borrow No-Show Fees", desc: "If a borrower fails to show your worker the job site or cancels at the last minute, fees apply automatically.", icon: "person_off" },
  { cardClass: "card-orange", title: "Overtime Protection", desc: "Any pre-authorized overtime is clearly documented and billed at the agreed rate — no ambiguity.", icon: "more_time" },
];

export default function HowLendingWorksPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://smartbench.com/" },
              { "@type": "ListItem", "position": 2, "name": "How Lending Works", "item": "https://smartbench.com/how-lending-works/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container hero-content">
          <h1>How Lending Employees Works</h1>
          <p className="hero-paragraph">
            When your crew is idle, they&apos;re still costing you money. SmartBench lets you lend them to
            vetted peer contractors — keeping your workers paid, your payroll covered, and your team intact
            for when your next project kicks off.
          </p>
          <div className="hero-buttons">
            <a href="/coming-soon" className="btn btn-primary btn-large">List Workers</a>
            <a href="/how-borrowing-works" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>How Borrowing Works</a>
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
              { icon: "gavel", label: "Non-Solicitation Protections" },
            ].map((item) => (
              <div key={item.label} className="trust-bar-item">
                <span className="material-symbols-outlined">{item.icon}</span>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Step-by-Step: How to Lend a Worker</h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {steps.map((step, i) => (
              <div key={step.n} style={{ display: "flex", gap: "32px", alignItems: "flex-start", padding: "32px 0", borderBottom: i < steps.length - 1 ? "1px solid #E5E7EB" : "none" }}>
                <div className="ht-number">{step.n}</div>
                <div>
                  <h3 style={{ fontSize: "1.25rem", color: "var(--secondary-color)", marginBottom: "0.5rem" }}>{step.title}</h3>
                  <p style={{ fontSize: "1rem", color: "var(--text-light)", margin: 0, lineHeight: 1.6 }}>{step.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Three Ways to List Your Workers</h2>
            <p className="lead-text">Match your listing type to the length of your scheduling gap.</p>
          </div>
          <div className="benefit-cards-grid">
            {lendingBenefits.map((bt) => (
              <div key={bt.title} className={`benefit-card ${bt.cardClass}`}>
                <div className="benefit-card-header">
                  <span className="material-symbols-outlined">{bt.icon}</span>
                  <h3>{bt.title}</h3>
                </div>
                <p>{bt.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Your Company Identity Is Protected</h2>
            <p className="lead-text">
              Your company name and worker photos are blurred in the marketplace until a borrower completes checkout.
              This means competitors can&apos;t browse your bench or know which workers you&apos;re making available.
            </p>
            <p className="lead-text">
              All borrowers are KYB-verified companies. They must agree to your non-solicitation terms as part of every booking.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Built-In Protections for Lenders</h2>
          </div>
          <div className="use-case-grid">
            {protections.map((p) => (
              <div key={p.title} className={`use-case-card ${p.cardClass}`}>
                <div className="use-case-header">
                  <span className="material-symbols-outlined">{p.icon}</span>
                  <h3>{p.title}</h3>
                </div>
                <p>{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-off-white">
        <div className="container">
          <div className="section-header center">
            <h2>What if There Is A Disagreement?</h2>
          </div>
          <div style={{ maxWidth: "800px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "40px" }}>
            <div>
              <strong style={{ color: "var(--secondary-color)", fontSize: "1.35rem", display: "block", fontFamily: "'Oswald', sans-serif", marginBottom: "0.5rem" }}>Evidence-Based Disputes:</strong>
              <p style={{ fontSize: "1.125rem", color: "var(--text-light)", lineHeight: 1.7, margin: 0 }}>
                Disagree on hours? Funds are immediately frozen in escrow. Both companies negotiate directly in-app using hard evidence (GPS coordinates, timestamps, and photos). We execute whatever settlement you both agree to.
              </p>
            </div>
            <div>
              <strong style={{ color: "var(--secondary-color)", fontSize: "1.35rem", display: "block", fontFamily: "'Oswald', sans-serif", marginBottom: "0.5rem" }}>Binding Arbitration:</strong>
              <p style={{ fontSize: "1.125rem", color: "var(--text-light)", lineHeight: 1.7, margin: 0 }}>
                What if we still can't agree? SmartBench requires that all parties agree to Arbitration before using the platform. The arbitrator will receive all the facts and will make a determination. SmartBench will execute the ruling of the arbitrator.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section bg-navy" style={{ position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", inset: 0, backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.08) 1px, transparent 0)", backgroundSize: "24px 24px", opacity: 0.3, pointerEvents: "none" }} />
        <div className="container" style={{ position: "relative", zIndex: 10 }}>
          <div className="section-header center" style={{ color: "white", marginBottom: 0 }}>
            <h2 style={{ color: "white", fontSize: "2.5rem" }}>One Account. Infinite Flexibility.</h2>
            <p className="lead-text" style={{ color: "#D1D5DB", margin: "0 auto" }}>
              In construction, the feast or famine pendulum swings both ways. With SmartBench, the same account you use
              to lend out your idle employees today can be used to borrow specialized labor from peer companies tomorrow.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>The Legal Part: How It Really Works</h2>
            <p className="lead-text">
              SmartBench uses Secondment and Tripartite Agreements which have been used by companies in many industries
              for decades. These contracts govern the Borrowed Servant dynamic and explicitly separate employer duties:
            </p>
          </div>
          <div className="problem-cards-grid" style={{ marginBottom: "40px" }}>
            {[
              { title: "You (The Lending Company)", desc: "Retain wage payment, payroll taxes, benefits, and the HR relationship." },
              { title: "The Borrower", desc: "Assumes day-to-day supervisory control and site-specific safety liability." },
            ].map((col) => (
              <div key={col.title} className="problem-card bg-white">
                <h3 style={{ fontSize: "1.35rem", fontFamily: "'Oswald', sans-serif" }}>{col.title}</h3>
                <p>{col.desc}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: "center" }}>
            <p style={{ fontSize: "1.35rem", lineHeight: 1.5, color: "var(--primary-color)", fontWeight: 600 }}>
              You get to cover the costs of your employee and improve your retention rate.
            </p>
          </div>
        </div>
      </section>

      <section className="final-cta-section">
        <div className="container">
          <div className="cta-card cta-final">
            <div className="cta-final-border-accent" />
            <div className="cta-final-layout">
              <div className="cta-final-text">
                <h2>Ready to Turn Idle Time Into Revenue?</h2>
                <p>Join our network of forward-thinking contractors who are monetizing their bench.</p>
              </div>
              <div className="cta-final-action">
                <a href="/coming-soon" className="btn btn-primary btn-large">
                  Join Now <span className="material-symbols-outlined" style={{ marginLeft: "8px", fontSize: "20px" }}>arrow_forward</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
