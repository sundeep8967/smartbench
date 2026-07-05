import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "SmartBench - Construction Workforce Marketplace",
  description: "Find skilled construction workers across all trades for residential and commercial projects. Peer-to-peer B2B construction labor sharing marketplace.",
  alternates: { canonical: "https://smartbench.com/construction-staffing/" },
  openGraph: {
    title: "Construction Staffing | SmartBench",
    description: "Find skilled construction workers across all trades.",
    url: "https://smartbench.com/construction-staffing/",
    type: "website",
  },
};

const steps = [
  { n: 1, title: "Search Marketplace", desc: "Browse workers by trade, job title, certifications, and availability. View real-time hourly rates." },
  { n: 2, title: "Transparent Checkout", desc: "Review insurance documents, licenses, and certifications before committing to any booking." },
  { n: 3, title: "Payment & Escrow", desc: "Payment is held in Stripe escrow until the timesheet is verified and approved." },
  { n: 4, title: "Worker Deploys", desc: "Worker arrives at your site and clocks in with GPS tracking via the SmartBench mobile app." },
  { n: 5, title: "Verify & Pay", desc: "Review the timesheet. Approve it and funds release to the lending contractor." },
];

const whyChoose = [
  { icon: "verified", title: "Real Skilled Pros", desc: "Every worker is an actively employed W-2 tradesperson — not an unemployed generalist from a temp pool." },
  { icon: "shield", title: "Zero Compliance Burden", desc: "The lending contractor handles payroll, taxes, workers' comp, and benefits. You get one clean invoice." },
  { icon: "lock", title: "Protected Network", desc: "Non-solicitation agreements, KYB verification, and escrow protect all parties in every booking." },
];

const trades = ["Electrical","Plumbing","HVAC","Carpentry","Concrete","Masonry","Roofing","Drywall","Painting","Flooring","Insulation","Siding","Solar","Tile","Garage Door"];

const cities = [
  { name: "Minneapolis, MN", href: "/construction-staffing/minneapolis-mn" },
  { name: "St. Paul, MN", href: "/construction-staffing/st-paul-mn" },
  { name: "Duluth, MN", href: "/construction-staffing/duluth-mn" },
  { name: "Rochester, MN", href: "/construction-staffing/rochester-mn" },
  { name: "Milwaukee, WI", href: "/construction-staffing/milwaukee-wi" },
  { name: "Madison, WI", href: "/construction-staffing/madison-wi" },
  { name: "Green Bay, WI", href: "/construction-staffing/green-bay-wi" },
  { name: "Appleton, WI", href: "/construction-staffing/appleton-wi" },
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

export default function ConstructionStaffingPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Construction Staffing", "item": "https://smartbench.com/construction-staffing/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Construction Staffing for <br /><span>Residential</span> and <span>Commercial Contractors</span></h1>
              <p className="hero-paragraph">
                SmartBench is not a construction temp agency. We&apos;re a peer-to-peer B2B labor marketplace
                connecting licensed contractors with skilled workers from other vetted peer companies — no markup,
                no unknowns, no agency overhead.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Workers</a>
                <a href="/locations" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>View Locations</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="SmartBench Construction Staffing" className="hero-side-img" />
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
            <h2>Why Most Construction Temp Agencies Fall Short</h2>
          </div>
          <div className="problem-cards-grid">
            {[
              { icon: "person_off", title: "Unemployed Generalists", desc: "Traditional agencies pool unemployed workers from a talent database. SmartBench workers are actively employed W-2 professionals at licensed peer companies." },
              { icon: "trending_down", title: "Heavy Markups", desc: "Temp agencies add 30–50% markups. SmartBench is a direct B2B marketplace — you pay the lending contractor's rate plus a transparent marketplace fee." },
              { icon: "visibility_off", title: "No Transparency", desc: "Agencies don't let you review credentials before booking. SmartBench shows insurance docs, licenses, and certifications at checkout." },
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
            <h2>How SmartBench Construction Staffing Works</h2>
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
            <h2>Why Contractors Choose SmartBench for Construction Staffing</h2>
          </div>
          <div className="problem-cards-grid">
            {whyChoose.map((item) => (
              <div key={item.title} className="problem-card bg-white">
                <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "1rem" }}>
                  <span className="material-symbols-outlined" style={{ fontSize: "32px", color: "var(--primary-color)" }}>{item.icon}</span>
                  <h3 style={{ margin: 0, color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", fontSize: "1.15rem" }}>{item.title}</h3>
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
            <h2>Find Construction Workers Across All Trades</h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center", marginBottom: "2rem" }}>
            {trades.map((trade) => (
              <span key={trade} style={{ padding: "8px 18px", border: "1px solid #E5E7EB", borderRadius: "9999px", fontSize: "0.9rem", fontWeight: 500, color: "var(--secondary-color)", backgroundColor: "#F9FAFB" }}>{trade}</span>
            ))}
          </div>
          <div style={{ textAlign: "center" }}>
            <a href="/skilled-trades" style={{ color: "var(--secondary-color)", fontWeight: 600, textDecoration: "none" }}>View All Trades →</a>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center">
            <h2>Find Construction Workers Near You</h2>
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
                <h2>Ready to Find Construction Workers?</h2>
                <p>Join the SmartBench network and access peer-vetted tradespeople in your market today.</p>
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
