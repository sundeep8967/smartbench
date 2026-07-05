import { Metadata } from "next";
import { NavBar } from "../../../_components/NavBar";
import { Footer } from "../../../_components/Footer";
import { faqs } from "./_data";

export const metadata: Metadata = {
  title: "Electrical Staffing Minneapolis, MN | SmartBench",
  description: "Find licensed electricians in Minneapolis, MN through SmartBench's peer-to-peer construction labor marketplace. Same-day, short-term, and long-term electrical workers.",
  alternates: { canonical: "https://smartbench.com/construction-staffing/electrical/minneapolis-mn/" },
  openGraph: {
    title: "Electrical Staffing Minneapolis, MN | SmartBench",
    description: "Find licensed electricians in Minneapolis, MN through SmartBench.",
    url: "https://smartbench.com/construction-staffing/electrical/minneapolis-mn/",
    type: "website",
  },
};

const steps = [
  { n: 1, title: "Search", desc: "Browse Minneapolis electricians by role, certifications, and availability." },
  { n: 2, title: "Review Credentials", desc: "See MN licenses, insurance docs, and OSHA certs before committing." },
  { n: 3, title: "Secure Checkout", desc: "Payment goes into Stripe escrow — not released until work is verified." },
  { n: 4, title: "Worker Deploys", desc: "Electrician arrives and clocks in with GPS tracking via the SmartBench app." },
  { n: 5, title: "Approve & Pay", desc: "Review the timesheet. Approve it and funds release to the lender." },
];

const roles = [
  { title: "Low Voltage Technician", icon: "cable" },
  { title: "Electrician Helper", icon: "handyman" },
  { title: "Electrician Apprentice", icon: "school" },
  { title: "Journeyman Electrician", icon: "bolt" },
  { title: "Master Electrician", icon: "workspace_premium" },
];

const trustCards = [
  { icon: "verified_user", label: "KYB-Verified Companies" },
  { icon: "security", label: "Insurance Required" },
  { icon: "payments", label: "Stripe Escrow Payments" },
  { icon: "gavel", label: "Non-Solicitation Protections" }
];

export default function MinneapolisElectricalConstructionPage() {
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
                { "@type": "ListItem", "position": 2, "name": "Construction Staffing", "item": "https://smartbench.com/construction-staffing/" },
                { "@type": "ListItem", "position": 3, "name": "Electrical", "item": "https://smartbench.com/construction-staffing/electrical/" },
                { "@type": "ListItem", "position": 4, "name": "Minneapolis, MN", "item": "https://smartbench.com/construction-staffing/electrical/minneapolis-mn/" }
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
              <h1>Electrical Staffing <span>Minneapolis, MN</span></h1>
              <p className="hero-paragraph">
                Find licensed electricians in Minneapolis through SmartBench&apos;s peer-to-peer B2B marketplace.
                All workers are actively employed by other vetted local electrical contractors — no agency overhead,
                no unknowns.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Find Minneapolis Electricians</a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img src="/marketing/marketplace-screen.png" alt="Minneapolis Electrical Staffing" className="hero-side-img" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-bar">
        <div className="container">
          <div className="trust-bar-grid">
            {trustCards.map((item) => (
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
            <h2>How Minneapolis Electrical Staffing Works</h2>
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
            <h2>Minneapolis Electrical Roles Available</h2>
          </div>
          <div className="feature-grid-compact">
            {roles.map((role) => (
              <div key={role.title} className="feature-card-compact bg-white" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "22px" }}>
                <span className="material-symbols-outlined" style={{ fontSize: "24px", color: "var(--primary-color)", flexShrink: 0 }}>{role.icon}</span>
                <span style={{ fontWeight: 600, color: "var(--secondary-color)", fontSize: "0.9rem" }}>{role.title}</span>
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

      <section className="page-section bg-light">
        <div className="container">
          <h2 style={{ fontSize: "1.25rem", color: "var(--secondary-color)", marginBottom: "1.5rem", textAlign: "center", fontFamily: "'Oswald', sans-serif" }}>Related Pages</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", justifyContent: "center" }}>
            {[
              { name: "Electrical Staffing Minneapolis, MN", href: "/electrical-staffing/minneapolis-mn" },
              { name: "Electrical Staffing Minnesota", href: "/electrical-staffing/minnesota-state" },
              { name: "Electrical Staffing Hub", href: "/electrical-staffing" },
              { name: "Construction Staffing Minneapolis", href: "/construction-staffing/minneapolis-mn" },
            ].map((link) => (
              <a key={link.name} href={link.href} style={{ padding: "10px 20px", border: "1px solid #E5E7EB", borderRadius: "9999px", textDecoration: "none", color: "var(--secondary-color)", fontWeight: 500, fontSize: "0.9rem", backgroundColor: "white" }}>{link.name}</a>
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
                <h2>Find Licensed Electricians in Minneapolis</h2>
                <p>Access peer-vetted electrical workers from verified Minneapolis-area contractors.</p>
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
