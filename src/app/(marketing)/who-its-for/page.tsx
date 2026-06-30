import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import "../styles/who-its-for.css";

export const metadata: Metadata = {
  title: "Who SmartBench Is For | Contractors & Trade Companies",
  description: "SmartBench serves general contractors, trade companies, and solopreneurs looking to optimize their construction workforce.",
};

export default function Page() {
  return (
    <>
      <NavBar activePage="who-its-for" />

      {/* Hero Section */}
      <section className="hero">
          <div className="container hero-content">
              <h1>Real Skilled Pros. <br /><span>No Gig Workers.</span></h1>
              <p className="hero-sub">SmartBench is not a temp agency.</p>
              <p className="hero-desc">We are a network of professional construction companies
                  who have found a better way to manage idle employees.</p>
              <div className="hero-cta">
                  <a href="/coming-soon" className="btn btn-primary btn-large">Get Started</a>
              </div>
          </div>
      </section>

      {/* Trades Section */}
      <section className="trades-section">
          <div className="container">
              <div className="section-header center">
                  <h2 style={{fontSize: '3rem', marginBottom: '2rem'}}>Whether you're a <span>General or a Trade
                          Contractor</span>,<br />
                      From Carpentry &amp; Flooring to HVAC &amp; Electrical,<br />
                      <span>We've got you covered.</span>
                  </h2>
              </div>

              <div className="trades-grid">
                  {[
                    { icon: "carpenter", label: "Carpentry", bg: "trade-bg-1" },
                    { icon: "grid_view", label: "Flooring", bg: "trade-bg-2" },
                    { icon: "hvac", label: "HVAC", bg: "trade-bg-3" },
                    { icon: "electrical_services", label: "Electrical", bg: "trade-bg-4" },
                    { icon: "plumbing", label: "Plumbing", bg: "trade-bg-5" },
                    { icon: "format_paint", label: "Painting", bg: "trade-bg-6" },
                  ].map(({ icon, label, bg }) => (
                    <div className="trade-card" key={label}>
                        <div className={`trade-bg ${bg}`}></div>
                        <div className="trade-content">
                            <span className="material-symbols-outlined trade-icon">{icon}</span>
                            <h3>{label}</h3>
                            <a href="/coming-soon" className="find-link">Find Workers <span className="material-symbols-outlined">arrow_forward</span></a>
                        </div>
                    </div>
                  ))}
              </div>

              <div className="see-all-container">
                  <a href="/coming-soon" className="find-link blue">See all Trades <span className="material-symbols-outlined">arrow_forward</span></a>
              </div>
          </div>
      </section>

      {/* Solopreneurs Section */}
      <section className="persona-section solopreneurs">
          <div className="container">
              <div className="section-header center" style={{marginBottom: '3rem'}}>
                  <span className="sub-header" style={{fontSize: '2.25rem'}}>For Solopreneurs</span>
              </div>
              <div className="split-layout align-center">
                  <div className="content-col">
                      <h2 style={{textAlign: 'left', marginBottom: '1.5rem'}}>Getting started on your own is tough.</h2>
                      <p className="lead-text" style={{margin: '0', textAlign: 'left', maxWidth: '500px'}}>Life is great when
                          you're busy, but challenging when you're not. We've created a better solution.</p>
                  </div>
                  <div className="content-col">
                      <div className="benefit-block slow">
                          <h3 style={{color: 'var(--secondary-color)', marginBottom: '0.5rem'}}>When you're slow</h3>
                          <p style={{margin: '0'}}>List yourself in the marketplace to help fellow companies and to keep earning.</p>
                      </div>
                      <div className="benefit-block busy">
                          <h3 style={{color: 'var(--secondary-color)', marginBottom: '0.5rem'}}>When you're busy</h3>
                          <p style={{margin: '0'}}>Scale like a union contractor with access to the most skilled employees from reputable peer companies.</p>
                      </div>
                  </div>
              </div>
          </div>
      </section>

      {/* Companies Section */}
      <section className="persona-section companies" style={{backgroundColor: '#f3f4f6'}}>
          <div className="container">
              <div className="section-header center">
                  <span className="sub-header" style={{fontSize: '2.25rem'}}>For Companies</span>
                  <h2>Whether you have a crew of one or ten</h2>
                  <p className="lead-text">Unbillable hours are the silent killer of construction margins. We help you bridge
                      the gaps so you never have to choose between profitability and keeping your team.</p>
              </div>
              <div className="split-layout">
                  <div className="split-col left-col card-orange-fill">
                      <div className="col-content">
                          <h3>When you're slow</h3>
                          <p className="col-tagline no-border-tagline">Retain your talent without the overhead. Don't let a
                              schedule gap force you to lay off good workers.</p>
                      </div>
                  </div>
                  <div className="split-col right-col">
                      <div className="col-content">
                          <h3>When you're busy</h3>
                          <p className="col-tagline no-border-tagline">Bid with confidence, not caution. Say yes to larger
                              projects without the risk of permanent hires.</p>
                      </div>
                  </div>
              </div>
          </div>
      </section>

      {/* Final CTA */}
      <section className="final-cta">
          <div className="container center">
              <h2 style={{fontSize: '2.5rem', marginBottom: '1rem'}}>Ready to stabilize your workforce?</h2>
              <p>Join our network of forward-thinking contractors who are reimaging their idle workforce.</p>
              <a href="/coming-soon" className="btn btn-primary btn-large">Join Now</a>
          </div>
      </section>

      <Footer />
    </>
  );
}
