import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "How Borrowing Works | SmartBench",
  description: "Learn how to find and book skilled construction workers through SmartBench's peer-to-peer marketplace. Secure payments, GPS tracking, and dispute resolution built in.",
  alternates: { canonical: "https://smartbench.com/how-borrowing-works/" },
  openGraph: {
    title: "How Borrowing Works | SmartBench",
    description: "Learn how to find and book skilled construction workers through SmartBench's peer-to-peer marketplace.",
    url: "https://smartbench.com/how-borrowing-works/",
    type: "website",
  },
};

const trustItems = [
  { icon: "verified_user", label: "KYB-Verified Companies" },
  { icon: "security", label: "Insurance Required" },
  { icon: "payments", label: "Stripe Escrow Payments" },
  { icon: "gavel", label: "Non-Solicitation Protections" },
];

const steps = [
  { n: 1, title: "Search the Marketplace", desc: "Browse verified contractors by trade, location, certifications, and availability. Worker profiles show experience, ratings, and hourly rate." },
  { n: 2, title: "Review & Checkout", desc: "Before committing, review the lending company's insurance, license documents, and worker certifications. Full transparency before you pay." },
  { n: 3, title: "Secure Payment via Stripe", desc: "Payment is processed through Stripe and held in escrow — not released until work is verified." },
  { n: 4, title: "Worker Shows Up", desc: "The worker arrives at your job site and clocks in via the SmartBench app with GPS verification." },
  { n: 5, title: "Approve & Release", desc: "At shift end, you review the timesheet. Approve it and funds release to the lender. Dispute it and they freeze in escrow." },
];

const bookingTypes = [
  { cardClass: "card-orange", title: "Same Day Booking", desc: "Emergency labor for today. Deploy a worker in hours for urgent project needs, sudden no-shows, or unexpected scope changes.", icon: "schedule" },
  { cardClass: "card-white", title: "Short Term Booking", desc: "Book workers for a week, a few weeks, or a month — ideal for covering PTO, weather delays, and project spikes.", icon: "calendar_month" },
  { cardClass: "card-navy", title: "Long Term Booking", desc: "Secure a skilled worker for an entire project — months at a time. Maximum schedule stability with full recall rights.", icon: "work" },
];

const realities = [
  { cardClass: "card-navy", title: "No-Show Protection", desc: "If a booked worker no-shows, the lender owes you a penalty — automatically enforced via contract.", icon: "verified_user" },
  { cardClass: "card-light", title: "Cancellations", desc: "Cancel with adequate notice and owe nothing. Cancel inside the window and a partial fee applies — protecting both sides.", icon: "cancel" },
  { cardClass: "card-white", title: "GPS Location & Time Tracking", desc: "Workers clock in and out with our mobile app. GPS coordinates are timestamped and stored as verifiable evidence.", icon: "location_on" },
  { cardClass: "card-orange", title: "Daily Verification", desc: "At the end of each shift, your supervisor receives a notification to confirm the worker's timesheet. You have 4 hours to approve or dispute it.", icon: "verified" },
];

export default function HowBorrowingWorksPage() {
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
              { "@type": "ListItem", "position": 2, "name": "How Borrowing Works", "item": "https://smartbench.com/how-borrowing-works/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container hero-content">
          <h1>How Borrowing Works</h1>
          <p className="hero-paragraph">
            SmartBench is a B2B marketplace where licensed, insured construction companies lend their
            idle employees to other qualified contractors. Here&apos;s exactly how it works when you&apos;re the one borrowing.
          </p>
          <div className="hero-buttons">
            <a href="/coming-soon" className="btn btn-primary btn-large">Find Workers</a>
            <a href="/how-lending-works" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>How Lending Works</a>
          </div>
        </div>
      </section>

      <section className="trust-bar">
        <div className="container">
          <div className="trust-bar-grid">
            {trustItems.map((item) => (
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
            <h2>Step-by-Step: How to Borrow a Worker</h2>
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
            <h2>Three Ways to Book Construction Workers</h2>
            <p className="lead-text">Every listing is categorized by how long you need the worker.</p>
          </div>
          <div className="benefit-cards-grid">
            {bookingTypes.map((bt) => (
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
            <h2>Privacy in the Marketplace</h2>
            <p className="lead-text">
              Company names and worker photos are blurred in the marketplace until you check out. This protects
              the lender&apos;s relationships while still giving you full visibility into the worker&apos;s skills,
              experience, and certifications.
            </p>
            <p className="lead-text">
              Once you complete checkout, the full company profile, contact information, and worker details are revealed
              so you can coordinate the deployment directly.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Built for the Realities of the Job Site</h2>
          </div>
          <div className="use-case-grid">
            {realities.map((r) => (
              <div key={r.title} className={`use-case-card ${r.cardClass}`}>
                <div className="use-case-header">
                  <span className="material-symbols-outlined">{r.icon}</span>
                  <h3>{r.title}</h3>
                </div>
                <p>{r.desc}</p>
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
                Disagree on hours? Funds are immediately frozen in escrow. Both companies negotiate directly in-app using
                hard evidence (GPS coordinates, timestamps, and photos). We execute whatever settlement you both agree to.
              </p>
            </div>
            <div>
              <strong style={{ color: "var(--secondary-color)", fontSize: "1.35rem", display: "block", fontFamily: "'Oswald', sans-serif", marginBottom: "0.5rem" }}>Binding Arbitration:</strong>
              <p style={{ fontSize: "1.125rem", color: "var(--text-light)", lineHeight: 1.7, margin: 0 }}>
                What if we still can&apos;t agree? SmartBench requires that all parties agree to Arbitration before using the
                platform. The arbitrator will receive all the facts and will make a determination. SmartBench will execute the ruling.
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
              With SmartBench, the same account you use to borrow workers when you&apos;re slammed can be used to lend
              your idle employees when you are slow.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>How The Legal Part Works</h2>
            <p className="lead-text">
              SmartBench uses Secondment and Tripartite Agreements as part of each booking. These types of contracts
              have been used in many industries for decades to share employees. Their primary purpose is to separate employer duties.
            </p>
          </div>
          <div className="problem-cards-grid" style={{ marginBottom: "40px" }}>
            {[
              { title: "The Lending Company", desc: "Retains the employee while taking care of wage payment, payroll taxes, and benefits." },
              { title: "You (The Borrower)", desc: "Assume day-to-day supervisory control and site-specific safety management." },
            ].map((col) => (
              <div key={col.title} className="problem-card bg-white">
                <h3 style={{ fontSize: "1.35rem", fontFamily: "'Oswald', sans-serif" }}>{col.title}</h3>
                <p>{col.desc}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: "center" }}>
            <p style={{ fontSize: "1.35rem", lineHeight: 1.5, color: "var(--primary-color)", fontWeight: 600 }}>
              You get the benefit of a highly skilled employee without the headaches.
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
                <h2>Ready to Take Workforce Management To The Next Level?</h2>
                <p>Join our network of forward-thinking contractors who are reimagining their idle workforce.</p>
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
