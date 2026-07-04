import { Metadata } from "next";
import { NavBar } from "../../_components/NavBar";
import { Footer } from "../../_components/Footer";

export const metadata: Metadata = {
  title: "SmartBench - Construction Workforce Marketplace",
  description: "Find licensed electricians for construction projects in Minneapolis, MN through SmartBench's peer-to-peer electrical staffing marketplace.",
  alternates: { canonical: "https://smartbench.com/skilled-trades/electrical/" },
  openGraph: {
    title: "SmartBench - Construction Workforce Marketplace",
    description: "Find licensed electricians for construction projects through SmartBench.",
    url: "https://smartbench.com/skilled-trades/electrical/",
    type: "website",
  },
};

const roles = [
  { title: "Low Voltage Technician", icon: "cable", desc: "Data, security systems, AV, and low-voltage wiring specialists." },
  { title: "Electrician Helper", icon: "handyman", desc: "General task support under direct electrician supervision." },
  { title: "Electrician Apprentice", icon: "school", desc: "State-registered apprentices working toward full licensure." },
  { title: "Journeyman Electrician", icon: "bolt", desc: "State-licensed journeymen for residential and commercial work." },
  { title: "Master Electrician", icon: "workspace_premium", desc: "Master-licensed for complex permits, oversight, and sign-off." },
];

const specialties = [
  "Residential New Construction","Commercial Tenant Improvement","Panel Upgrades & Service Changes",
  "NFPA 70E Arc Flash Safety","Low Voltage Systems","Solar & Battery Storage","EV Charging Installation",
  "Industrial Electrical","Lighting & Controls","Underground / Conduit Work",
];

const certs = [
  "State Journeyman License","State Apprentice Registration","OSHA 10 / OSHA 30",
  "NFPA 70E Arc Flash","Low Voltage License","First Aid / CPR","Lift Operation",
];

export default function SkilledTradesElectricalPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Skilled Trades", "item": "https://smartbench.com/skilled-trades/" },
              { "@type": "ListItem", "position": 3, "name": "Electrical", "item": "https://smartbench.com/skilled-trades/electrical/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Electrical Contractors on SmartBench</h1>
              <p className="hero-paragraph">
                Browse licensed electricians available for same-day, short-term, and long-term placements.
                All workers are actively employed W-2 professionals at verified peer electrical contractors.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Electricians</a>
                <a href="/electrical-staffing" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>Electrical Staffing Hub</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="Electrical Trade Workers" className="hero-side-img" />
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
          <div className="section-header center">
            <h2>Electrical Roles Available on SmartBench</h2>
            <p className="lead-text">Every role is an actively employed W-2 tradesperson. No unemployed generalists.</p>
          </div>
          <div className="feature-grid-compact">
            {roles.map((role) => (
              <div key={role.title} className="feature-card-compact bg-light">
                <div className="feature-card-compact-header">
                  <span className="material-symbols-outlined">{role.icon}</span>
                  <h3>{role.title}</h3>
                </div>
                <p>{role.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "60px" }}>
            <div>
              <h2 style={{ fontSize: "1.5rem", color: "var(--secondary-color)", marginBottom: "1.5rem", fontFamily: "'Oswald', sans-serif" }}>Electrical Specialties</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {specialties.map((s) => (
                  <div key={s} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 16px", backgroundColor: "white", borderRadius: "0.5rem", border: "1px solid #E5E7EB" }}>
                    <span className="material-symbols-outlined" style={{ fontSize: "18px", color: "var(--primary-color)" }}>check_circle</span>
                    <span style={{ fontSize: "0.9rem", color: "var(--secondary-color)", fontWeight: 500 }}>{s}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h2 style={{ fontSize: "1.5rem", color: "var(--secondary-color)", marginBottom: "1.5rem", fontFamily: "'Oswald', sans-serif" }}>Certifications & Licenses</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {certs.map((c) => (
                  <div key={c} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 16px", backgroundColor: "white", borderRadius: "0.5rem", border: "1px solid #E5E7EB" }}>
                    <span className="material-symbols-outlined" style={{ fontSize: "18px", color: "var(--primary-color)" }}>badge</span>
                    <span style={{ fontSize: "0.9rem", color: "var(--secondary-color)", fontWeight: 500 }}>{c}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>Find Electricians by Location</h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
            {[
              { name: "Minneapolis, MN", href: "/electrical-staffing/minneapolis-mn" },
              { name: "St. Paul, MN", href: "/electrical-staffing/st-paul-mn" },
              { name: "Duluth, MN", href: "/electrical-staffing/duluth-mn" },
              { name: "Rochester, MN", href: "/electrical-staffing/rochester-mn" },
              { name: "Milwaukee, WI", href: "/electrical-staffing/milwaukee-wi" },
            ].map((city) => (
              <a key={city.name} href={city.href} style={{ padding: "10px 20px", border: "1px solid #E5E7EB", borderRadius: "9999px", textDecoration: "none", color: "var(--secondary-color)", fontWeight: 500, fontSize: "0.9rem", backgroundColor: "#F9FAFB" }}>{city.name}</a>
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
                <p>Access peer-vetted electricians from other licensed contractors in your market.</p>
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
