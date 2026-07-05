import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "Monetize Idle Construction Employees | SmartBench",
  description: "Stop paying construction workers to sit idle. SmartBench lets you lend your bench to vetted peer contractors and earn revenue during slow periods.",
  alternates: { canonical: "https://smartbench.com/monetize-idle-construction-employees/" },
  openGraph: {
    title: "Monetize Idle Construction Employees | SmartBench",
    description: "Stop paying construction workers to sit idle. Earn revenue during slow periods.",
    url: "https://smartbench.com/monetize-idle-construction-employees/",
    type: "website",
  },
};

const benefits = [
  { icon: "tune", title: "Keep 100% of Your Rate", desc: "You set the hourly rate. SmartBench charges a marketplace fee to the borrower on top of your rate — not deducted from your earnings." },
  { icon: "trending_up", title: "Turn a Cost into Cash Flow", desc: "Instead of paying your idle workers to do nothing, they generate B2B revenue for your company while on another contractor's job site." },
  { icon: "lock", title: "Escrow Protection", desc: "All payments are held in Stripe escrow and only released once the timesheet is approved. You never chase an invoice." },
  { icon: "timer", title: "4-Hour Auto-Approval", desc: "If the borrower doesn't dispute a timesheet within 4 hours of submission, it's automatically approved and funds release." },
  { icon: "receipt_long", title: "Automated Lien Waivers", desc: "Lien waivers are generated and signed automatically with every booking. No paperwork headaches." },
  { icon: "payments", title: "Fast and Flexible Payouts", desc: "Funds are released after each approved timesheet. No waiting 30 days for payment." },
];

const whenToList = [
  { cardClass: "card-navy", icon: "umbrella", title: "Rain Outs", desc: "When weather grounds your crew, list them for same-day bookings and recover the lost day's wages by deploying them to an indoor project at a peer contractor." },
  { cardClass: "card-light", icon: "hourglass_empty", title: "Waiting on Permits & Inspections", desc: "Project held up waiting on the city inspector? Don't pay your crew to wait. List them short-term and bring them back the moment you're cleared to continue." },
  { cardClass: "card-white", icon: "money_off", title: "You Didn't Win a Bid", desc: "You staffed up for a job, submitted your bid, and didn't win it. Now you have workers and no project. List them long-term until your next project starts." },
  { cardClass: "card-orange", icon: "event_busy", title: "Seasonal Slowdowns", desc: "Winter is slow for your trade but busy for others. Instead of laying off your best people, lend them to busy trades and keep them on your payroll." },
];

const controlFeatures = [
  { icon: "settings", title: "You Set the Terms", desc: "You decide the hourly rate, available dates, trade, and which certifications the borrower must hold." },
  { icon: "cancel", title: "Late Cancellation Penalties", desc: "If a borrower cancels inside the window, they owe you a penalty fee — automatically enforced by contract." },
  { icon: "timer", title: "Minimum Billable Hours", desc: "Every booking has a minimum billing floor. Even if the borrower sends your worker home early, you get paid the minimum." },
  { icon: "person_off", title: "No-Show Fees", desc: "If a borrower fails to receive your worker, they're penalized. You're never left holding the bag." },
];

export default function MonetizeIdleEmployeesPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Monetize Idle Employees", "item": "https://smartbench.com/monetize-idle-construction-employees/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Monetize Idle <br /><span>Construction Employees</span></h1>
              <p className="hero-paragraph">
                The feast or famine cycle doesn&apos;t have to destroy your profit margins. When your crew is
                idle, SmartBench lets you lend them to vetted peer contractors — turning a fixed payroll cost
                into a revenue stream.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Start Listing Workers</a>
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
            <h2>The Hidden Costs of an Idle Workforce Are Crushing Your Profit Margins</h2>
          </div>
          <div className="problem-cards-grid">
            {[
              { title: "The Hidden Costs of an Idle Workforce", desc: "Every day a skilled worker sits idle costs you their wages, benefits, and any overhead — with zero revenue to offset it. Even at 8–10% idle time annually, the cost is thousands per employee per year." },
              { title: "How Feast or Famine Stifles Business Growth", desc: "The cyclical nature of construction forces contractors to choose between overstaffing (high idle cost) or understaffing (missed project opportunities). SmartBench eliminates that tradeoff." },
              { title: "Competing with Union Stability (Without the Union)", desc: "Union contractors offer workers consistent employment because they can move workers between contractors. SmartBench gives non-union contractors the same labor mobility." },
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
            <h2>Turn Your Fixed Labor Costs Into Variable Revenue</h2>
            <p className="lead-text">
              SmartBench is the first peer-to-peer B2B construction labor marketplace. When your workers are idle,
              list them. When they&apos;re booked by a peer contractor, you earn revenue.
            </p>
          </div>
          <div className="feature-grid-compact">
            {benefits.map((b) => (
              <div key={b.title} className="feature-card-compact">
                <div className="feature-card-compact-header">
                  <span className="material-symbols-outlined">{b.icon}</span>
                  <h3>{b.title}</h3>
                </div>
                <p>{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>When To List Your Idle Workers</h2>
          </div>
          <div className="use-case-grid">
            {whenToList.map((wl) => (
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
          <div className="problem-cards-grid">
            {controlFeatures.map((cf) => (
              <div key={cf.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "0.75rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "28px", color: "var(--primary-color)", flexShrink: 0 }}>{cf.icon}</span>
                  <h3 style={{ fontSize: "1rem", fontWeight: 600, color: "var(--secondary-color)", margin: 0, fontFamily: "'Oswald', sans-serif" }}>{cf.title}</h3>
                </div>
                <p>{cf.desc}</p>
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
                <h2>Ready to Turn Idle Time Into Revenue?</h2>
                <p>Join our network of forward-thinking contractors who are monetizing their bench.</p>
              </div>
              <div className="cta-final-action">
                <a href="/coming-soon" className="btn btn-primary btn-large">
                  Start Listing <span className="material-symbols-outlined" style={{ marginLeft: "8px", fontSize: "20px" }}>arrow_forward</span>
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
