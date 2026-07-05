import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Listing Types: Same-Day, Short-Term & Long-Term | SmartBench",
  description: "Understand the three ways to list your idle construction workers on SmartBench — same-day, short-term, and long-term bookings — and which is right for your situation.",
  alternates: { canonical: "https://smartbench.com/listing-types-same-day-short-long/" },
  openGraph: {
    title: "Listing Types: Same-Day, Short-Term & Long-Term | SmartBench",
    description: "Understand the three ways to list your idle construction workers on SmartBench.",
    url: "https://smartbench.com/listing-types-same-day-short-long/",
    type: "website",
  },
};

const listingTypes = [
  {
    title: "Same-Day Listing",
    icon: "bolt",
    cardClass: "card-navy",
    description: "Your worker is available today. The borrower can have them on-site within hours. Minimum of 4 billable hours. Perfect for covering unexpected gaps and emergencies.",
    duration: "4 hours – 1 day",
    bestFor: "Unexpected gaps, emergency cover",
    notice: "No advance notice required",
  },
  {
    title: "Short-Term Listing",
    icon: "calendar_month",
    cardClass: "card-white",
    description: "List your worker for a few days to a few weeks. Great for covering PTO, weather delays, or a temporary project spike. Both parties agree on the duration upfront.",
    duration: "2 days – 4 weeks",
    bestFor: "PTO coverage, project spikes, weather delays",
    notice: "24–48 hours cancellation notice",
  },
  {
    title: "Long-Term Listing",
    icon: "date_range",
    cardClass: "card-orange",
    description: "Lend your worker for months. The borrower integrates them fully into their crew. You retain recall rights with proper notice. Full-project placements with weekly payouts.",
    duration: "1 month+",
    bestFor: "Project-length placements, major gaps",
    notice: "7–14 day recall notice period",
  },
];

const protections = [
  { icon: "tune", title: "You Set the Terms & Keep 100% of Your Rate", desc: "You decide the hourly rate, availability window, and duration. SmartBench charges a marketplace fee on top — never taken from your rate." },
  { icon: "gavel", title: "Non-Solicitation Built In", desc: "Every borrower agrees to non-solicitation terms as part of the booking. No poaching risk." },
  { icon: "receipt_long", title: "Automated Lien Waivers", desc: "Lien waivers are generated and signed automatically as part of each booking — no paperwork hassle." },
  { icon: "account_balance_wallet", title: "Zero Payroll Burden for the Borrower", desc: "The lender (you) retains all payroll obligations. The borrower gets one clean invoice." },
  { icon: "schedule", title: "The 4-Hour Trial Period", desc: "Borrowers can cancel within the first 4 hours if the worker doesn't match expectations. Protects both sides." },
  { icon: "lock", title: "Escrow Protection & Auto-Approval", desc: "Funds are held in escrow. Timesheets auto-approve if the borrower doesn't respond within 4 hours of submission." },
  { icon: "more_time", title: "Pre-Authorized Custom Overtime", desc: "Any overtime must be agreed to before work begins. No surprise charges." },
  { icon: "verified_user", title: "Evidence-Based Dispute Resolution", desc: "GPS data, photos, and timestamps form the evidence basis for any dispute. Binding arbitration is the final backstop." },
];

export default function ListingTypesPage() {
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
        <div className="container hero-content">
          <div className="section-header center" style={{ color: "white", marginBottom: 0 }}>
            <h1 style={{ color: "white" }}>Listing Types: Same-Day, Short-Term &amp; Long-Term</h1>
            <p className="hero-paragraph" style={{ maxWidth: "700px", margin: "0 auto" }}>
              SmartBench offers three distinct listing types for lenders. Each one matches a specific kind of idle time.
              Understanding which to use ensures you maximize earnings and protect your workers.
            </p>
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

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Three Ways to List Your Idle Workers</h2>
            <p className="lead-text">
              Choose the listing type that matches the length of your scheduling gap.
            </p>
          </div>
          <div className="benefit-cards-grid">
            {listingTypes.map((lt) => (
              <div key={lt.title} className={`benefit-card ${lt.cardClass}`}>
                <div className="benefit-card-header">
                  <span className="material-symbols-outlined">{lt.icon}</span>
                  <h3>{lt.title}</h3>
                </div>
                <p>{lt.description}</p>
                <div style={{ borderTop: `1px solid ${lt.cardClass === "card-white" ? "#E5E7EB" : "rgba(255,255,255,0.25)"}`, paddingTop: "1rem", display: "flex", flexDirection: "column", gap: "0.5rem", marginTop: "auto" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontSize: "0.8rem", fontWeight: 600, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.05em" }}>Duration</span>
                    <span style={{ fontSize: "0.9rem", fontWeight: 600 }}>{lt.duration}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ fontSize: "0.8rem", fontWeight: 600, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.05em" }}>Best For</span>
                    <span style={{ fontSize: "0.85rem", fontWeight: 500, textAlign: "right", maxWidth: "60%" }}>{lt.bestFor}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Every Booking Is Protected</h2>
            <p className="lead-text">
              Regardless of which listing type you choose, SmartBench has built-in protections for both lenders and borrowers.
            </p>
          </div>
          <div className="feature-grid-compact">
            {protections.map((p) => (
              <div key={p.title} className="feature-card-compact">
                <div className="feature-card-compact-header">
                  <span className="material-symbols-outlined">{p.icon}</span>
                  <h3>{p.title}</h3>
                </div>
                <p>{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="faq-section bg-white">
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
          <h2 style={{ color: "white", fontSize: "2.5rem", marginBottom: "1rem" }}>Ready to List Your Workers?</h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "1.125rem", marginBottom: "2rem", maxWidth: "600px", margin: "0 auto 2rem" }}>Turn idle payroll into revenue. Create your first listing in minutes.</p>
          <a href="/coming-soon" className="btn btn-primary btn-large">Get Started Free</a>
        </div>
      </section>

      <Footer />
    </>
  );
}
