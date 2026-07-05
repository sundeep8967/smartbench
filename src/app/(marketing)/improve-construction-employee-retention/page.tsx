import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "Retain Your Best Employees Without Losing Money | SmartBench",
  description: "The feast or famine cycle is the fastest way to lose your best tradespeople. Don't let a schedule gap force you to lay off good workers — lend them to vetted peer companies instead.",
  alternates: { canonical: "https://smartbench.com/improve-construction-employee-retention/" },
  openGraph: {
    title: "Retain Your Best Employees Without Losing Money | SmartBench",
    description: "Don't let a schedule gap force you to lay off good workers — lend them to vetted peer companies instead.",
    url: "https://smartbench.com/improve-construction-employee-retention/",
    type: "website",
  },
};

const whenToLend = [
  { cardClass: "card-navy", icon: "ac_unit", title: "Seasonal Slowdowns", desc: "Keep your crew on the payroll during winter by lending them to indoor trades that stay busy year-round — HVAC, electrical, drywall, painting." },
  { cardClass: "card-light", icon: "event_busy", title: "Project Pushbacks", desc: "Project start pushed 6 weeks by the owner? Instead of suspending pay or losing your crew, lend them out for the duration and recall them when the project starts." },
  { cardClass: "card-white", icon: "gavel", title: "Bridging the Bid Gap", desc: "Between bids and before the next project kicks off? List your workers rather than reducing hours or imposing mandatory PTO." },
  { cardClass: "card-orange", icon: "beach_access", title: "Avoiding Unpaid PTO", desc: "Rather than forcing unpaid time off during a slow spell, lend your workers so they can keep their 40-hour paycheck — and stay loyal to you." },
];

const retentionBenefits = [
  { icon: "person", title: "Retain Your Core Team on Your W-2", desc: "Your workers stay employed under your company during the lending period. They don't leave. They don't have to find other work. They stay yours." },
  { icon: "payments", title: "Continuous Income (The 40-Hour Guarantee)", desc: "Workers who get a steady 40 hours — even through a lending arrangement — stay loyal. Money uncertainty is the #1 reason construction workers leave." },
  { icon: "shield", title: "Risk-Free Deployment", desc: "Non-solicitation agreements, KYB verification, and insurance requirements protect your workers and your company during every lending engagement." },
];

const controlFeatures = [
  { icon: "manage_accounts", title: "Total Control Over Deployment", desc: "You approve every booking request. You set the acceptable trades, job sites, and working conditions your workers will be placed in." },
  { icon: "keyboard_return", title: "Full Recall Rights", desc: "As soon as your project is ready, recall your workers with proper notice. They come back to your payroll and your job site." },
];

const trustCards = [
  { icon: "verified_user", title: "Insurance Verification" },
  { icon: "gavel", title: "Non-Solicitation" },
  { icon: "payments", title: "Secure Payments" },
  { icon: "location_on", title: "GPS & Timeclock" },
  { icon: "star", title: "Rating System" },
  { icon: "schedule", title: "Trial Period" },
  { icon: "badge", title: "Licenses & Certifications" },
  { icon: "visibility_off", title: "Privacy" },
];

export default function ImproveRetentionPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Improve Employee Retention", "item": "https://smartbench.com/improve-construction-employee-retention/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Retain Your Best Employees <br /><span>Without Losing Money</span></h1>
              <p className="hero-paragraph">
                The &ldquo;feast or famine&rdquo; cycle is the fastest way to lose your best tradespeople. Don&apos;t
                let a schedule gap force you to lay off good workers. Lend them to vetted peer companies so they
                keep earning, and bring them back the second you need them.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Start Retaining Workers</a>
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

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header" style={{ textAlign: "left" }}>
            <h2>The True Cost of Employee Turnover in the Skilled Trades</h2>
          </div>
          <div className="problem-cards-grid">
            {[
              { title: "Why the Best Construction Workers Leave", desc: "The #1 reason top tradespeople quit? Inconsistent income. When the project ends and the layoffs begin, your best people don't wait — they take a job somewhere else. And they don't come back." },
              { title: "The Crushing ROI of Replacing Skilled Labor", desc: "Recruiting and onboarding a skilled tradesperson can cost $5,000–$15,000 in lost productivity, training time, and recruiting fees. Every preventable layoff is money down the drain." },
              { title: "Competing with Union Stability (Without the Union)", desc: "Union contractors retain workers by moving them between jobs in their network. SmartBench gives non-union contractors the same ability — without the union structure or dues." },
            ].map((item) => (
              <div key={item.title} className="problem-card">
                <h3 style={{ fontSize: "1.1rem", color: "var(--secondary-color)", marginBottom: "0.75rem", fontFamily: "'Oswald', sans-serif" }}>{item.title}</h3>
                <p>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Stop the &ldquo;Feast or Famine&rdquo; Employee Turnover Cycle</h2>
            <p className="lead-text">
              SmartBench lets you lend your idle workers to peer contractors during slow periods. Your workers keep
              their paycheck. You keep your team. You recall them the moment your next project starts.
            </p>
          </div>
          <div className="problem-cards-grid">
            {retentionBenefits.map((rb) => (
              <div key={rb.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "1rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "32px", color: "var(--primary-color)", flexShrink: 0 }}>{rb.icon}</span>
                  <h3 style={{ margin: 0, color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", fontSize: "1.15rem" }}>{rb.title}</h3>
                </div>
                <p style={{ margin: 0, color: "var(--text-light)", lineHeight: 1.6 }}>{rb.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>When to Lend Your Workers to Keep Them Employed</h2>
          </div>
          <div className="use-case-grid">
            {whenToLend.map((wl) => (
              <div key={wl.title} className={`use-case-card ${wl.cardClass}`}>
                <div className="use-case-header">
                  <span className="material-symbols-outlined">{wl.icon}</span>
                  <h3>{wl.title}</h3>
                </div>
                <p>{wl.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>You Are In Total Control</h2>
          </div>
          <div className="problem-cards-grid" style={{ maxWidth: "800px", margin: "0 auto" }}>
            {controlFeatures.map((cf) => (
              <div key={cf.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "1rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "32px", color: "var(--primary-color)" }}>{cf.icon}</span>
                  <h3 style={{ margin: 0, color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", fontSize: "1.15rem" }}>{cf.title}</h3>
                </div>
                <p style={{ margin: 0, color: "var(--text-light)", lineHeight: 1.6 }}>{cf.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Every Booking Is Protected</h2>
          </div>
          <div className="trade-pills" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px,1fr))", gap: "16px" }}>
            {trustCards.map((tc) => (
              <div key={tc.title} className="trade-pill" style={{ padding: "20px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <span className="material-symbols-outlined" style={{ fontSize: "28px", color: "var(--primary-color)", display: "block", marginBottom: "8px" }}>{tc.icon}</span>
                <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--secondary-color)" }}>{tc.title}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="final-cta-section">
        <div className="container">
          <div className="cta-card cta-final">
            <div className="cta-final-border-accent" />
            <div className="cta-final-layout">
              <div className="cta-final-text">
                <h2>Ready to Stop Losing Your Best Workers?</h2>
                <p>Join our network of contractors who keep their teams together through every slow season.</p>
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
