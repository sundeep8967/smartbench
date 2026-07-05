import { Metadata } from "next";
import { NavBar } from "../../_components/NavBar";
import { Footer } from "../../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Electrical Staffing Minnesota | SmartBench",
  description: "Find licensed electricians across Minnesota — Minneapolis, St. Paul, Duluth, Rochester, and more. Peer-to-peer electrical labor marketplace for MN contractors.",
  alternates: { canonical: "https://smartbench.com/electrical-staffing/minnesota-state/" },
  openGraph: {
    title: "Electrical Staffing Minnesota | SmartBench",
    description: "Find licensed electricians across Minnesota.",
    url: "https://smartbench.com/electrical-staffing/minnesota-state/",
    type: "website",
  },
};

const mnCities = [
  { name: "Minneapolis", href: "/electrical-staffing/minneapolis-mn" },
  { name: "St. Paul", href: "/electrical-staffing/st-paul-mn" },
  { name: "Bloomington", href: "/electrical-staffing/bloomington-mn" },
  { name: "Duluth", href: "/electrical-staffing/duluth-mn" },
  { name: "Rochester", href: "/electrical-staffing/rochester-mn" },
  { name: "St. Cloud", href: "/electrical-staffing/st-cloud-mn" },
  { name: "Mankato", href: "/electrical-staffing/mankato-mn" },
  { name: "Brainerd", href: "/electrical-staffing/brainerd-mn" },
];

const roles = [
  { title: "Low Voltage Technician", icon: "cable", desc: "Data, security systems, AV, and low-voltage wiring." },
  { title: "Electrician Helper", icon: "handyman", desc: "General task support under direct electrician supervision." },
  { title: "Electrician Apprentice", icon: "school", desc: "State-registered apprentices working toward licensure." },
  { title: "Journeyman Electrician", icon: "bolt", desc: "State-licensed journeymen for residential and commercial work." },
  { title: "Master Electrician", icon: "workspace_premium", desc: "Master-licensed electricians for complex permits and oversight." },
];

export default function MNElectricalStaffingPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              "itemListElement": [
                { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://smartbench.com/" },
                { "@type": "ListItem", "position": 2, "name": "Electrical Staffing", "item": "https://smartbench.com/electrical-staffing/" },
                { "@type": "ListItem", "position": 3, "name": "Minnesota State", "item": "https://smartbench.com/electrical-staffing/minnesota-state/" }
              ]
            },
            {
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
            }
          ]),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>Electrical Staffing <span>Minnesota</span></h1>
              <p className="hero-paragraph">
                SmartBench connects Minnesota electrical contractors with licensed journeymen, registered
                apprentices, and low voltage technicians from other vetted local companies — same-day, short-term,
                and long-term, no agency markup.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find MN Electricians</a>
                <a href="/electrical-staffing/minneapolis-mn" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>Minneapolis →</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="Minnesota Electrical Staffing" className="hero-side-img" />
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
            <h2>Find Electricians in Minnesota Cities</h2>
          </div>
          <div className="locations-grid">
            {mnCities.map((city) => (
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
            <h2>Minnesota Electrical Roles Available</h2>
          </div>
          <div className="feature-grid-compact">
            {roles.map((role) => (
              <div key={role.title} className="feature-card-compact bg-white">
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

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>How Minnesota Electrical Staffing Works on SmartBench</h2>
          </div>
          <div className="horizontal-timeline">
            {[
              { n: 1, title: "Search", desc: "Filter by trade, city, certifications, and availability. See real-time hourly rates." },
              { n: 2, title: "Checkout", desc: "Review MN-compliant licenses, insurance docs, and OSHA certs before committing." },
              { n: 3, title: "Escrow", desc: "Payment is held in Stripe escrow — not released until the shift is verified." },
              { n: 4, title: "Deploy", desc: "The electrician arrives and clocks in with GPS tracking on the SmartBench app." },
              { n: 5, title: "Approve", desc: "Review the timesheet and approve to release funds from escrow." },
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

      <section className="final-cta-section">
        <div className="container">
          <div className="cta-card cta-final">
            <div className="cta-final-border-accent" />
            <div className="cta-final-layout">
              <div className="cta-final-text">
                <h2>Find Licensed Electricians in Minnesota</h2>
                <p>Join SmartBench and access peer-vetted electrical workers across the Twin Cities and beyond.</p>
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
