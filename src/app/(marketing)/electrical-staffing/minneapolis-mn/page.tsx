import { Metadata } from "next";
import { NavBar } from "../../_components/NavBar";
import { Footer } from "../../_components/Footer";
import { CapabilitiesSection, WorkerMarquee, FaqAccordionItem } from "./_client";
import { faqs } from "./_data";
import "./electrical-staffing-minneapolis.css";

/* ─── SEO Metadata ──────────────────────────────────────────── */
export const metadata: Metadata = {
  title: "Electrical Staffing Minneapolis | SmartBench",
  description:
    "Book electricians in Minneapolis through SmartBench — Helpers through Master Electricians from vetted non-union peer companies, available in hours",
  alternates: {
    canonical: "https://smartbench.com/electrical-staffing/minneapolis-mn/",
  },
  openGraph: {
    title: "Electrical Staffing Minneapolis | SmartBench",
    description:
      "Book electricians in Minneapolis through SmartBench — Helpers through Master Electricians from vetted non-union peer companies, available in hours",
    url: "https://smartbench.com/electrical-staffing/minneapolis-mn/",
    type: "website",
    images: [{ url: "https://smartbench.com/marketing/logo-wide.png" }],
  },
};

/* ─── Schema JSON-LD ────────────────────────────────────────── */
const schemaService = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Electrician Staffing in Minneapolis, MN",
  provider: { "@type": "Organization", name: "SmartBench", url: "https://smartbench.com" },
  areaServed: { "@type": "AdministrativeArea", name: "Minneapolis, Minnesota" },
  serviceType: "Electrician Staffing",
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Electrician Staffing Offers",
    itemListElement: [
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Electrician Helper" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Electrician Apprentice" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Journeyman Electrician" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Master Electrician" } },
      { "@type": "Offer", itemOffered: { "@type": "Service", name: "Low Voltage Technician" } },
    ],
  },
};

const schemaBreadcrumb = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "SmartBench", item: "https://smartbench.com" },
    { "@type": "ListItem", position: 2, name: "Electrical Staffing", item: "https://smartbench.com/electrical-staffing/" },
    { "@type": "ListItem", position: 3, name: "Minneapolis, MN", item: "https://smartbench.com/electrical-staffing/minneapolis-mn/" },
  ],
};

const schemaFaq = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

/* ─── Page ──────────────────────────────────────────────────── */
export default function ElectricalStaffingMinneapolisPage() {
  return (
    <>
      {/* JSON-LD Schema */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaService) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaBreadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaFaq) }} />

      <NavBar />

      {/* ── Section 1: Hero ─────────────────────────────────── */}
      <section className="hero">
        <div className="container hero-content">
          <div className="hero-split">
            <div className="hero-left">
              <h1>
                Electrical Staffing <br />
                <span>in Minneapolis, MN</span>
              </h1>
              <div className="breadcrumbs">
                <a href="/">SmartBench</a>
                <span>&gt;</span>
                <a href="/electrical-staffing/">Electrical Staffing</a>
                <span>&gt;</span>
                <span>Minneapolis, MN</span>
              </div>
              <p className="hero-paragraph">
                SmartBench is a marketplace that connects Minneapolis electrical contractors to share their
                idle electricians during project gaps. Browse worker profiles, see their ratings, skills,
                certifications, hourly rate, and book in minutes. It&apos;s a modern, more transparent
                alternative to electrical temp agencies in Minneapolis.
              </p>
              <div className="hero-buttons">
                <a href="/coming-soon" className="btn btn-primary btn-large">Sign Up</a>
                <a href="/coming-soon" className="btn btn-secondary btn-large" style={{ borderColor: "white", color: "white" }}>
                  Find Electricians
                </a>
              </div>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img
                  src="/marketing/marketplace-screen.png"
                  alt="SmartBench Marketplace Screen"
                  className="hero-side-img"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 1B: Trust Bar ────────────────────────────── */}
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

      {/* ── Better Option to Electrical Temp Agency ─────────── */}
      <section
        className="better-option-section"
        style={{ padding: "100px 0", backgroundColor: "var(--bg-white)", borderBottom: "1px solid #E5E7EB" }}
      >
        <div className="container" style={{ textAlign: "left" }}>
          <h2
            style={{
              fontFamily: "'Oswald', sans-serif",
              fontSize: "2.5rem",
              color: "var(--secondary-color)",
              marginBottom: "1.5rem",
              textAlign: "left",
            }}
          >
            Looking for an Electrical Temp Agency in Minneapolis?
          </h2>
          <p style={{ fontSize: "1.125rem", lineHeight: "1.6", color: "var(--text-light)", marginBottom: "1.25rem", textAlign: "left" }}>
            Electrical temp agencies have been the default answer for decades. For most contractors the process is
            slow, the margins are high, and you rarely have visibility into who&apos;s coming until they&apos;re
            already on your job site.
          </p>
          <p style={{ fontSize: "1.125rem", lineHeight: "1.6", color: "var(--text-light)", marginBottom: 0, textAlign: "left" }}>
            SmartBench replaces this opacity with transparency. Electrical contractors across Minneapolis
            list their idle electricians when they have scheduling gaps. You see the worker&apos;s credentials,
            certifications, and hourly rate before you commit. No surprises.
          </p>
        </div>
      </section>

      {/* ── How It Works ────────────────────────────────────── */}
      <section className="how-it-works-opt2" style={{ borderBottom: "1px solid #E5E7EB", padding: "100px 0" }}>
        <div className="container">
          <div className="section-header" style={{ textAlign: "left", maxWidth: "100%", marginLeft: 0, marginRight: 0 }}>
            <h2
              style={{
                textAlign: "left",
                fontFamily: "'Oswald', sans-serif",
                fontSize: "2.5rem",
                color: "var(--secondary-color)",
                marginBottom: "1.5rem",
              }}
            >
              How To Hire Temporary Electricians With SmartBench
            </h2>
            <p
              className="lead-text"
              style={{ textAlign: "left", fontSize: "1.125rem", lineHeight: "1.6", color: "var(--text-light)", maxWidth: "100%" }}
            >
              SmartBench takes the proven industry practice of sharing crews between friendly competitors and
              formalizes it into a secure, digital B2B marketplace.
            </p>
          </div>

          <div className="horizontal-timeline">
            {[
              { n: 1, title: "Search Marketplace", desc: "Browse workers by trade, job title or certifications. See their experience, ratings, and hourly rate." },
              { n: 2, title: "Transparent Checkout", desc: "Review relevant licenses, insurance documents, and certifications for the lending company and worker before you commit." },
              { n: 3, title: "Payment & Escrow", desc: "We use Stripe to process your payment and hold the money in escrow until work is performed." },
              { n: 4, title: "Worker Deploys", desc: "The worker arrives on-site and uses our timeclock with GPS tracking to clock into their shift." },
              { n: 5, title: "Verify & Pay", desc: "The worker submits their timesheet. Once verified, funds are released from escrow to the Lender." },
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

      {/* ── Market Insights ─────────────────────────────────── */}
      <section
        className="listings-section-no-cards"
        style={{ backgroundColor: "#F3F4F6", padding: "80px 0", borderBottom: "1px solid #E5E7EB" }}
      >
        <div className="container">
          <div className="section-header" style={{ textAlign: "left", maxWidth: "100%", marginBottom: "3.5rem" }}>
            <h2 style={{ textAlign: "left", maxWidth: "100%", marginLeft: 0, marginRight: 0 }}>
              Temporary Electrical Labor Market Insights in Minneapolis, MN
            </h2>
            <p className="lead-text" style={{ textAlign: "left", maxWidth: "100%", marginLeft: 0, marginRight: 0 }}>
              SmartBench tracks temporary labor supply, demand, and hourly rates across Minnesota
              in real time. Below you will find state-wide market dynamics.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "64px" }}>
            {[
              {
                label: "Supply Metrics",
                cards: [
                  { icon: "badge", title: "By Job Title", items: ["Electrician Apprentice", "Low Voltage Technician", "Electrician Helper"] },
                  { icon: "construction", title: "By Specialties", items: ["Residential Projects", "Commercial Installs", "Service & Troubleshooting"] },
                  { icon: "verified", title: "By Certifications", items: ["OSHA 10 Safety Certification", "Apprentice State Registration (MN)", "Journeyman Wireman License"] },
                ],
              },
              {
                label: "Demand Metrics",
                cards: [
                  { icon: "badge", title: "By Job Title", items: ["Journeyman Electrician", "Master Electrician", "Low Voltage Technician"] },
                  { icon: "construction", title: "By Specialties", items: ["Residential Services", "Remodeling & Retrofits", "Commercial Rough-Ins"] },
                  { icon: "verified", title: "By Certifications", items: ["Journeyman Wireman License", "OSHA 10 Safety Card", "ESA Certified Alarm Technician"] },
                ],
              },
            ].map((row) => (
              <div key={row.label}>
                <h3
                  style={{
                    fontFamily: "'Oswald', sans-serif",
                    fontSize: "1.8rem",
                    color: "var(--secondary-color)",
                    marginTop: 0,
                    marginBottom: "28px",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    border: "none",
                    paddingBottom: 0,
                  }}
                >
                  {row.label}
                </h3>
                <div className="ledger-topics-grid">
                  {row.cards.map((card) => (
                    <div key={card.title} className="insight-list-card">
                      <div className="insight-card-title-area">
                        <span className="material-symbols-outlined">{card.icon}</span>
                        <h4>{card.title}</h4>
                      </div>
                      <ol style={{ margin: 0, paddingLeft: "20px", lineHeight: "1.8", fontSize: "1.1rem" }}>
                        {card.items.map((item) => (
                          <li key={item} style={{ color: "var(--text-light)" }}>{item}</li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Roles Available ─────────────────────────────────── */}
      <section className="roles-section">
        <div className="container">
          <div className="roles-layout">
            <div className="roles-left">
              <h2>Electrical Roles Available in Minneapolis</h2>
              <p>
                From entry-level helpers to master electricians, SmartBench covers the full spectrum of
                electrical talent. Every worker is an active, employed professional at a peer company—not
                an unemployed temp.
              </p>
              <a href="/coming-soon" className="btn btn-primary">Browse Electricians</a>
            </div>
            <div className="roles-right">
              {[
                { icon: "construction", title: "Electrician Helper", desc: "Assists journeymen with material handling, basic wiring prep, and site cleanup.", rate: "$22–$28/hr" },
                { icon: "school", title: "Electrician Apprentice", desc: "State-registered apprentice with hands-on training across residential & commercial projects.", rate: "$28–$36/hr" },
                { icon: "electrical_services", title: "Low Voltage Technician", desc: "Installs data, security, fire alarm, and AV systems. No high-voltage license required.", rate: "$30–$42/hr" },
                { icon: "bolt", title: "Journeyman Electrician", desc: "State-licensed journeyman for full electrical installations—commercial, residential, industrial.", rate: "$36–$52/hr" },
                { icon: "verified", title: "Master Electrician", desc: "Fully licensed for permit pulls, inspections, and complex project leadership.", rate: "$50–$70/hr" },
              ].map((role) => (
                <div key={role.title} className="role-card">
                  <div className="role-icon">
                    <span className="material-symbols-outlined">{role.icon}</span>
                  </div>
                  <div className="role-info">
                    <h3>{role.title}</h3>
                    <p>{role.desc}</p>
                    <span className="role-rate">{role.rate}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Electrical Capabilities (interactive tabs — client) ── */}
      <CapabilitiesSection />

      {/* ── Worker Marquee (animated — client) ──────────────── */}
      <WorkerMarquee />

      {/* ── Trust Layer ─────────────────────────────────────── */}
      <section className="trust-layer">
        <div className="container">
          <div className="section-header center">
            <h2>Every Booking Is Protected</h2>
            <p className="lead-text">Our platform provides the trust layer so you can share labor with peace of mind.</p>
          </div>
          <div className="trust-grid-row">
            {[
              { icon: "shield", title: "Insurance Verification", desc: "KYB-verified companies. See insurance documents before booking a worker." },
              { icon: "gavel", title: "Non-Solicitation", desc: "Made a part of every booking to protect your workforce from poaching." },
              { icon: "payments", title: "Secure Payments", desc: "Stripe secure payments with escrow to protect both sides." },
              { icon: "location_on", title: "GPS & Timeclock", desc: "Workers use our platform to clock in and out with location tracking." },
              { icon: "star", title: "Rating System", desc: "Transparent performance and skill reviews after each job." },
              { icon: "schedule", title: "Trial Period", desc: "Look for companies that offer a Trial Period, up to 4 hours." },
              { icon: "badge", title: "Licenses & Certifications", desc: "Relevant company and worker documents are provided during checkout." },
              { icon: "visibility_off", title: "Privacy", desc: "Company names and photos are blurred in the Marketplace until checkout." },
            ].map((card) => (
              <div key={card.title} className="trust-card">
                <span className="material-symbols-outlined">{card.icon}</span>
                <h3>{card.title}</h3>
                <p>{card.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Policies ────────────────────────────────────────── */}
      <section className="policies-section">
        <div className="container">
          <div className="policies-layout">
            <div className="policies-info">
              <h2>Built-In Rules That Protect Everyone</h2>
              <p>
                SmartBench automates the administrative side of labor sharing. Our platform enforces
                consistent policies for every booking so both lenders and borrowers are always protected.
              </p>
            </div>
            <div className="policies-grid">
              {[
                { icon: "schedule", title: "4-Hour Cancellation Policy" },
                { icon: "timer", title: "Minimum 4-Hour Shift" },
                { icon: "lunch_dining", title: "Custom Lunch & Break Rules" },
                { icon: "receipt_long", title: "Automated Timesheets" },
                { icon: "account_balance_wallet", title: "Daily Escrow Payouts" },
                { icon: "description", title: "One Invoice, Zero Payroll Work" },
                { icon: "more_time", title: "Pre-Authorized Custom Overtime" },
                { icon: "history_edu", title: "Automated Lien Waivers" },
                { icon: "handshake", title: "B2B Non-Solicitation Built In" },
                { icon: "gavel", title: "Evidence-Based Dispute Resolution" },
              ].map((p) => (
                <div key={p.title} className="policy-card">
                  <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                    <div className="vertical-card-icon" style={{ color: "var(--primary-color)" }}>
                      <span className="material-symbols-outlined" style={{ fontSize: "40px" }}>{p.icon}</span>
                    </div>
                    <h3 style={{ margin: 0, color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif" }}>{p.title}</h3>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Sibling Trades ──────────────────────────────────── */}
      <section className="locations-served-right">
        <div className="locations-map-container">
          <img src="/marketing/trades.png" alt="Trades Icon" className="locations-map-bg" />
        </div>
        <div className="container">
          <div className="locations-layout">
            <div className="locations-content">
              <h2>More Trades Available in Minneapolis</h2>
              <p className="locations-paragraph">
                Need to supplement other skilled trades on your job site? SmartBench connects you
                with vetted professionals across multiple trade categories in the Twin Cities.
              </p>
              <div className="locations-grid-5">
                {[
                  { label: "Plumbing", href: "/plumbing-staffing/minneapolis-mn/" },
                  { label: "Carpentry", href: "/carpentry-staffing/minneapolis-mn/" },
                  { label: "HVAC", href: "/hvac-staffing/minneapolis-mn/" },
                  { label: "Concrete", href: "/concrete-staffing/minneapolis-mn/" },
                  { label: "Roofing", href: "/roofing-staffing/minneapolis-mn/" },
                  { label: "Painting", href: "/painting-staffing/minneapolis-mn/" },
                  { label: "Drywall", href: "/drywall-staffing/minneapolis-mn/" },
                ].map((t) => (
                  <a key={t.label} href={t.href} className="location-link-card">{t.label}</a>
                ))}
              </div>
              <div style={{ marginTop: "2rem" }}>
                <a href="/locations/" className="all-trades-link-btn">
                  All Construction Staffing Markets{" "}
                  <span className="material-symbols-outlined">arrow_forward</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Sibling Cities ──────────────────────────────────── */}
      <section className="locations-served">
        <div className="locations-map-container">
          <img src="/marketing/map-bg.png" alt="Locations Map" className="locations-map-bg" />
        </div>
        <div className="container">
          <div className="locations-layout">
            <div className="locations-content">
              <h2>Electrical Staffing Available in Other Cities</h2>
              <div className="locations-grid-5">
                {[
                  { label: "St. Paul, MN", href: "/electrical-staffing/st-paul-mn/" },
                  { label: "Bloomington, MN", href: "/electrical-staffing/bloomington-mn/" },
                  { label: "Duluth, MN", href: "/electrical-staffing/duluth-mn/" },
                  { label: "Rochester, MN", href: "/electrical-staffing/rochester-mn/" },
                  { label: "St. Cloud, MN", href: "/electrical-staffing/st-cloud-mn/" },
                  { label: "Mankato, MN", href: "/electrical-staffing/mankato-mn/" },
                  { label: "Brainerd, MN", href: "/electrical-staffing/brainerd-mn/" },
                  { label: "Fargo, ND", href: "/electrical-staffing/fargo-nd/" },
                  { label: "Hudson, WI", href: "/electrical-staffing/hudson-wi/" },
                ].map((city) => (
                  <a key={city.label} href={city.href} className="location-link-card">{city.label}</a>
                ))}
              </div>
              <div style={{ marginTop: "2rem" }}>
                <a href="/locations/" className="all-trades-link-btn">
                  All Construction Staffing Markets{" "}
                  <span className="material-symbols-outlined">arrow_forward</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ (interactive accordion — client) ─────────────── */}
      <section className="faq-section">
        <div className="container">
          <div className="section-header center">
            <h2>Frequently Asked Questions</h2>
          </div>
          <div className="faq-accordion">
            {faqs.map((faq, i) => (
              <FaqAccordionItem key={i} item={faq} />
            ))}
          </div>
        </div>
      </section>

      {/* ── Final CTA ────────────────────────────────────────── */}
      <section className="elec-final-cta">
        <div className="container">
          <h2>Ready to Find Electricians in Minneapolis?</h2>
          <p>
            Join Minneapolis electrical contractors already using SmartBench to fill gaps with trusted,
            vetted peers—on their timeline, at a transparent rate.
          </p>
          <a href="/coming-soon" className="btn btn-primary btn-large">Get Started Free</a>
        </div>
      </section>

      <Footer />
    </>
  );
}
