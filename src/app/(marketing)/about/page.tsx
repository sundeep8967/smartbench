import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "About Us | SmartBench",
  description:
    "The 'feast or famine' cycle is the fastest way to lose your best tradespeople. SmartBench was created to solve real operational problems contractors face every day.",
  alternates: { canonical: "https://smartbench.com/about/" },
  openGraph: {
    title: "About Us | SmartBench",
    description: "SmartBench takes the age-old practice of sharing employees with friendly competitors and builds a secure, structured marketplace around it.",
    url: "https://smartbench.com/about/",
    type: "website",
  },
};

export default function AboutPage() {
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
              { "@type": "ListItem", "position": 2, "name": "About Us", "item": "https://smartbench.com/about/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="hero-split">
            <div className="hero-left">
              <h1>About Us</h1>
              <p className="hero-paragraph">
                SmartBench was created from a relentless drive to solve real operational
                problems contractors face every single day ... having too many workers, or not enough.
              </p>
              <p className="hero-paragraph">
                For decades, contractors have flattened their feast or famine construction
                cycle by sharing employees with friendly competitors using a handshake deal. But, it only works
                to the extent of your network. SmartBench takes this same survival instinct and built a secure,
                structured marketplace around it, so you can easily share labor with any qualified peer company.
              </p>
            </div>
            <div className="hero-right">
              <div className="hero-side-img-wrapper">
                <img
                  src="/marketing/marketplace-screen.png"
                  alt="SmartBench Marketplace"
                  className="hero-side-img"
                />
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
          <div className="section-header">
            <h2>The Future of Workforce Management is Here</h2>
            <p className="lead-text">
              The construction industry is built on unpredictability. For decades, contractors have been forced
              into a losing choice during schedule gaps: pay employees to sweep the shop just to keep them on the
              payroll, or lay them off and risk losing them to a competitor.
            </p>
            <p className="lead-text">
              With the average construction field worker facing 8–10% idle time annually, this inefficiency costs
              the industry billions and crushes small business profit margins. We built SmartBench to fix this by
              formalizing the age-old practice of &ldquo;sharing employees&rdquo; with friendly competitors into a
              secure, digital marketplace built for the modern contractor.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-light">
        <div className="container">
          <div className="section-header center" style={{ maxWidth: "900px", margin: "0 auto" }}>
            <h2>Our Mission</h2>
            <p className="lead-text">
              To bring absolute elasticity to the construction workforce and help contractors eliminate the
              financial drain of idle time, retain top-tier talent, and confidently bid on larger projects by
              unlocking access to highly-skilled, peer-vetted tradespeople when it&apos;s time to scale.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div className="section-header">
            <h2>Founded in 2026</h2>
            <p className="lead-text">
              SmartBench is revolutionizing temporary labor in the construction industry by providing a unique
              tech-driven alternative to the traditional temp agency. Built by a construction and technology
              entrepreneur who has spent his career operating at the intersection of IT and construction,
              SmartBench leverages advanced technology to connect businesses with dependable workers. We&apos;re
              redefining productivity in the construction trades.
            </p>
          </div>
        </div>
      </section>

      <section className="final-cta-section">
        <div className="container">
          <div className="cta-card cta-final">
            <div className="cta-final-border-accent" />
            <div className="cta-final-layout">
              <div className="cta-final-text">
                <h2>Ready to Take Workforce Management To The Next Level?</h2>
                <p>Join our network of forward-thinking contractors who are reimagining their idle workforce.</p>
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
