import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "Construction Skilled Trades We Offer | SmartBench",
  description: "Browse all skilled construction trades available on SmartBench. From electrical to concrete, roofing to HVAC — find peer-vetted tradespeople near you.",
  alternates: { canonical: "https://smartbench.com/skilled-trades/" },
  openGraph: {
    title: "Construction Skilled Trades We Offer | SmartBench",
    description: "Browse all skilled construction trades available on SmartBench.",
    url: "https://smartbench.com/skilled-trades/",
    type: "website",
  },
};

const trades = [
  { name: "Appliance Installation", href: "#", icon: "home_repair_service" },
  { name: "Carpentry", href: "/skilled-trades/carpentry/", icon: "carpenter" },
  { name: "Cleaning", href: "#", icon: "cleaning_services" },
  { name: "Concrete", href: "/skilled-trades/concrete/", icon: "foundation" },
  { name: "Countertops", href: "#", icon: "countertops" },
  { name: "Demolition", href: "#", icon: "delete_sweep" },
  { name: "Drywall", href: "/skilled-trades/drywall/", icon: "wall" },
  { name: "Electrical", href: "/skilled-trades/electrical/", icon: "bolt" },
  { name: "Erosion Control", href: "#", icon: "water" },
  { name: "Excavation & Sitework", href: "#", icon: "construction" },
  { name: "Fencing", href: "#", icon: "fence" },
  { name: "Fireplaces", href: "#", icon: "fireplace" },
  { name: "Flooring", href: "/skilled-trades/flooring/", icon: "grid_view" },
  { name: "Garage Door", href: "/skilled-trades/garage-door/", icon: "garage" },
  { name: "General Labor", href: "#", icon: "engineering" },
  { name: "Gutters", href: "#", icon: "water_drop" },
  { name: "Hazardous Materials", href: "#", icon: "warning" },
  { name: "HVAC", href: "/skilled-trades/hvac/", icon: "hvac" },
  { name: "Insulation", href: "/skilled-trades/insulation/", icon: "layers" },
  { name: "Iron Worker", href: "#", icon: "hardware" },
  { name: "Landscaping", href: "#", icon: "nature" },
  { name: "Masonry", href: "/skilled-trades/masonry/", icon: "domain" },
  { name: "Mirrors & Glass", href: "#", icon: "window" },
  { name: "Painting", href: "/skilled-trades/painting/", icon: "format_paint" },
  { name: "Plumbing", href: "/skilled-trades/plumbing/", icon: "plumbing" },
  { name: "Roofing", href: "/skilled-trades/roofing/", icon: "roofing" },
  { name: "Siding, Soffit, Fascia", href: "/skilled-trades/siding/", icon: "home" },
  { name: "Solar", href: "/skilled-trades/solar/", icon: "wb_sunny" },
  { name: "Stucco & Plaster", href: "#", icon: "texture" },
  { name: "Tile", href: "/skilled-trades/tile/", icon: "grid_3x3" },
  { name: "Windows & Exterior Doors", href: "/skilled-trades/window-door/", icon: "door_back" },
];

export default function SkilledTradesPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Skilled Trades", "item": "https://smartbench.com/skilled-trades/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container hero-content">
          <div className="section-header center" style={{ color: "white", marginBottom: 0 }}>
            <h1 style={{ color: "white" }}>Construction Skilled Trades We Offer</h1>
            <p className="hero-paragraph" style={{ maxWidth: "700px", margin: "0 auto" }}>
              SmartBench connects you with peer-vetted, actively employed tradespeople across all major
              construction specialties in Minnesota, Wisconsin, and beyond.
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

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header center">
            <h2>All Skilled Trades</h2>
            <p className="lead-text">Click a trade to browse available workers in your area.</p>
          </div>
          <div className="location-cards-grid">
            {trades.map((trade) => (
              <a key={trade.name} href={trade.href} className="location-link-card" style={{ gap: "12px", justifyContent: "flex-start" }}>
                <span className="material-symbols-outlined" style={{ fontSize: "22px" }}>{trade.icon}</span>
                <span>{trade.name}</span>
              </a>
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
                <h2>Don&apos;t See Your Trade?</h2>
                <p>We&apos;re adding new trades regularly. Sign up and we&apos;ll notify you when your trade goes live.</p>
              </div>
              <div className="cta-final-action">
                <a href="/coming-soon" className="btn btn-primary btn-large">
                  Join the Waitlist <span className="material-symbols-outlined" style={{ marginLeft: "8px", fontSize: "20px" }}>arrow_forward</span>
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
