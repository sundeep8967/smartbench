import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { BlogClient } from "./_client";

export const metadata: Metadata = {
  title: "SmartBench Blog - Construction Labor & Workforce Management Insights",
  description: "Expert insights on construction labor sharing, workforce management, employee retention, and the peer-to-peer staffing marketplace.",
  alternates: { canonical: "https://smartbench.com/blog/" },
  openGraph: {
    title: "SmartBench Blog",
    description: "Expert insights on construction labor sharing, workforce management, and employee retention.",
    url: "https://smartbench.com/blog/",
    type: "website",
  },
};

const featuredCards = [
  { href: "/blog/hidden-cost-idle-employees-construction", badge: "Workforce Management", title: "The Hidden Cost of Idle Employees in Construction" },
  { href: "/blog/reduce-labor-costs-construction-without-layoffs", badge: "Workforce Management", title: "Reduce Labor Costs Without Layoffs" },
  { href: "/blog/losing-good-workers-construction-cost", badge: "Construction Staffing", title: "Why Losing Good Workers Costs More Than You Think" },
  { href: "/blog/feast-or-famine-construction-cycle", badge: "Workforce Management", title: "The Feast or Famine Construction Cycle" },
  { href: "/blog/scale-like-union-contractor-without-union", badge: "For Companies", title: "Scale Like a Union Contractor (Without the Union)" },
  { href: "/blog/smartbench-vs-temp-agency", badge: "Construction Staffing", title: "Why SmartBench Is Not a Temp Agency" },
  { href: "/blog/problem-with-construction-temp-agencies", badge: "For Companies", title: "The Problem With Construction Temp Agencies" },
  { href: "/blog/keep-employees-employed-year-round", badge: "Workforce Management", title: "How to Keep Your Best Employees Employed Year-Round" },
  { href: "/blog/reduce-employee-turnover-construction", badge: "Workforce Management", title: "How to Reduce Employee Turnover in Construction" },
];

export default function BlogPage() {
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
              { "@type": "ListItem", "position": 2, "name": "Blog", "item": "https://smartbench.com/blog/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container hero-content">
          <div className="section-header center" style={{ color: "white", marginBottom: 0 }}>
            <h1 style={{ color: "white" }}>Blog</h1>
            <p className="hero-paragraph" style={{ maxWidth: "600px", margin: "0 auto" }}>
              Construction labor insights, workforce management strategies, and SmartBench updates.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-white" style={{ paddingTop: "80px", paddingBottom: 0 }}>
        <div className="container">
          <a
            href="/blog/hidden-cost-idle-employees-construction"
            style={{ display: "flex", gap: "48px", alignItems: "center", textDecoration: "none", backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: "1.25rem", padding: "48px", marginBottom: "60px" }}
          >
            <div style={{ flex: 1 }}>
              <span style={{ backgroundColor: "var(--primary-color)", color: "white", fontSize: "0.7rem", fontWeight: 700, padding: "3px 10px", borderRadius: "4px", textTransform: "uppercase", letterSpacing: "0.05em", display: "inline-block", marginBottom: "1rem" }}>Featured</span>
              <h2 style={{ fontSize: "2rem", color: "var(--secondary-color)", lineHeight: 1.3, marginBottom: "1rem", fontFamily: "'Oswald', sans-serif" }}>Hidden Cost of Idle Employees</h2>
              <p style={{ fontSize: "1.1rem", color: "var(--text-light)", lineHeight: 1.7, marginBottom: "1rem" }}>
                Every day a skilled worker sits idle costs you their wages, benefits, and overhead — with zero revenue to offset it. Learn the true math behind idle time in construction.
              </p>
              <div style={{ display: "flex", gap: "8px", fontSize: "0.85rem", color: "var(--text-light)", fontWeight: 500 }}>
                <span>June 24, 2026</span><span>•</span><span>5 min read</span>
              </div>
            </div>
            <div style={{ width: "280px", height: "200px", backgroundColor: "#E5E7EB", borderRadius: "1rem", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <span className="material-symbols-outlined" style={{ fontSize: "72px", color: "#D1D5DB" }}>article</span>
            </div>
          </a>

          <h2 style={{ fontSize: "1.5rem", color: "var(--secondary-color)", marginBottom: "1.5rem", fontFamily: "'Oswald', sans-serif" }}>Featured Posts</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px,1fr))", gap: "16px", marginBottom: "60px" }}>
            {featuredCards.slice(1).map((card) => (
              <a
                key={card.href}
                href={card.href}
                style={{ textDecoration: "none", backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: "0.875rem", padding: "20px", display: "flex", flexDirection: "column", gap: "8px" }}
              >
                <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--primary-color)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{card.badge}</span>
                <p style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--secondary-color)", margin: 0, lineHeight: 1.4 }}>{card.title}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <BlogClient />

      <Footer />
    </>
  );
}
