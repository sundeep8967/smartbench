import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "Electrical Staffing Agency | SmartBench",
  description: "Find licensed electricians — Journeyman, Apprentice, Master — through SmartBench's peer-to-peer B2B marketplace. No agency markup, verified by other contractors.",
  alternates: { canonical: "https://smartbench.com/electrical-staffing/" },
  openGraph: {
    title: "Electrical Staffing Agency | SmartBench",
    description: "Find licensed electricians through SmartBench's peer-to-peer B2B marketplace.",
    url: "https://smartbench.com/electrical-staffing/",
    type: "website",
  },
};

const steps = [
  { n: 1, title: "Search Marketplace", desc: "Browse licensed electricians by job title, certifications, and availability. See real-time hourly rates." },
  { n: 2, title: "Transparent Checkout", desc: "Review insurance docs, licenses, and OSHA certifications before committing to a booking." },
  { n: 3, title: "Payment & Escrow", desc: "Payment is captured through Stripe and held in escrow until the timesheet is approved." },
  { n: 4, title: "Worker Deploys", desc: "The electrician arrives at your job site and clocks in with GPS tracking via the SmartBench app." },
  { n: 5, title: "Verify & Pay", desc: "Review and approve the timesheet. Funds release from escrow to the lending contractor." },
];

const roles = [
  { title: "Low Voltage Technician", desc: "Data, security systems, AV, and low-voltage wiring." },
  { title: "Electrician Helper", desc: "General task support under direct electrician supervision." },
  { title: "Electrician Apprentice", desc: "State-registered apprentices working toward licensure." },
  { title: "Journeyman Electrician", desc: "State-licensed journeymen for residential and commercial work." },
  { title: "Master Electrician", desc: "Master-licensed electricians for complex permits and oversight." },
];

const cities = [
  { name: "Minneapolis, MN", href: "/electrical-staffing/minneapolis-mn" },
  { name: "St. Paul, MN", href: "/electrical-staffing/st-paul-mn" },
  { name: "Duluth, MN", href: "/electrical-staffing/duluth-mn" },
  { name: "Rochester, MN", href: "/electrical-staffing/rochester-mn" },
  { name: "Milwaukee, WI", href: "/electrical-staffing/milwaukee-wi" },
  { name: "Madison, WI", href: "/electrical-staffing/madison-wi" },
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

export default function ElectricalStaffingPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Electrical Staffing", "item": "https://smartbench.com/electrical-staffing/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Electrical Staffing for <br /><span>Residential</span> and <span>Commercial Contractors</span></h1>
              <p className="hero-paragraph">
                SmartBench is not an electrical temp agency. We&apos;re a peer-to-peer B2B marketplace where licensed
                electrical contractors lend their idle journeymen and apprentices to other vetted contractors — no agency markup, no unknowns.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Electricians</a>
                <a href="/electrical-staffing/minneapolis-mn" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>Minneapolis →</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="SmartBench Electrical Staffing" className="hero-side-img" />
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
          <div className="section-header" style={{ textAlign: "left" }}>
            <h2>Why Most Electrical Temp Agencies Fall Short</h2>
          </div>
          <div className="problem-cards-grid">
            {[
              { icon: "person_off", title: "Unemployed Generalists", desc: "Traditional agencies pull from a pool of unemployed workers. SmartBench workers are actively employed W-2 electricians at another licensed contractor." },
              { icon: "trending_down", title: "Heavy Markups", desc: "Agencies add 30–50% markups on top of wages. SmartBench is a direct B2B marketplace — you pay the contractor's rate plus a transparent marketplace fee." },
              { icon: "badge", title: "No Credential Visibility", desc: "Agencies rarely let you see licenses and certifications before the worker shows up. SmartBench shows all documents at checkout." },
            ].map((item) => (
              <div key={item.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "28px", color: "var(--primary-color)" }}>{item.icon}</span>
                  <h3 style={{ margin: 0, color: "var(--secondary-color)", fontSize: "1.05rem", fontFamily: "'Oswald', sans-serif" }}>{item.title}</h3>
                </div>
                <p style={{ margin: 0, color: "var(--text-light)", lineHeight: 1.6 }}>{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>How SmartBench Electrical Staffing Works</h2>
          </div>
          <div className="horizontal-timeline">
            {steps.map((step) => (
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
            <h2>Electrical Roles, Skills, and Certifications</h2>
          </div>
          <div className="feature-grid-compact">
            {roles.map((role) => (
              <div key={role.title} className="feature-card-compact bg-white">
                <div className="feature-card-compact-header">
                  <span className="material-symbols-outlined">bolt</span>
                  <h3>{role.title}</h3>
                </div>
                <p>{role.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Find Electricians in Your City</h2>
          </div>
          <div className="locations-grid">
            {cities.map((city) => (
              <a key={city.name} href={city.href} className="location-card">
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span className="material-symbols-outlined location-card-icon">location_on</span>
                  {city.name}
                </span>
                <span className="material-symbols-outlined location-card-arrow">arrow_forward</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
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
                <h2>Ready to Find Licensed Electricians?</h2>
                <p>Join the SmartBench network and access peer-vetted electrical workers in your market.</p>
              </div>
              <div className="cta-final-action">
                <a href="/coming-soon" className="btn btn-primary btn-large">
                  Get Started <span className="material-symbols-outlined" style={{ marginLeft: "8px", fontSize: "20px" }}>arrow_forward</span>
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
