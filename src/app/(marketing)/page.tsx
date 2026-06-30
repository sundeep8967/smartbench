import { Metadata } from "next";
import { NavBar } from "./_components/NavBar";
import { Footer } from "./_components/Footer";

export const metadata: Metadata = {
  title: "SmartBench | Construction Labor Marketplace — Find & List Workers",
  description: "SmartBench is a marketplace designed to solve the Feast or Famine labor cycle in construction. Access vetted, local workers when you're busy, and lend them out when you're not.",
};

export default function Page() {
  return (
    <>
      <NavBar />

      {/* Hero Section */}
      <section className="hero">
        <div className="container hero-content">
            <h1>Construction is volatile. <br /><span>Your workforce shouldn’t be.</span></h1>
            <p className="hero-sub">SmartBench is a marketplace designed to solve the Feast or Famine labor cycle in construction.</p>
            <p className="hero-desc">Access vetted, local workers when you're busy, and lend them out when you’re not.</p>
            <div className="hero-cta">
                <a href="/coming-soon" className="btn btn-primary btn-large">Get Started</a>
            </div>
        </div>
      </section>

      {/* Reimagining Section */}
      <section className="reimagining">
        <div className="container">
            <div className="split-layout align-center">
                <div className="visual-col">
                    <div className="split-col" style={{padding: '24px', marginBottom: '0'}}>
                        <img src="/marketing/marketplace-screen.png" alt="SmartBench Marketplace Screen" className="side-img" />
                    </div>
                </div>
                <div className="content-col">
                    <h2>Reimagining Idle Workers In Construction</h2>
                    <p className="lead-text">You know the drill. One month you’re turning away work because you’re short-staffed; the next month you’re paying employees to sweep the shop just to keep them on payroll.</p>
                    <p className="highlight-text">SmartBench helps you bridge the gaps.</p>
                </div>
            </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="how-it-works">
        <div className="container">
            <div className="section-header center">
                <span className="sub-header" style={{fontSize: '2.25rem'}}>How It Works</span>
                <h2>One Platform, Two Solutions</h2>
            </div>

            <div className="split-layout">
                {/* Left Column */}
                <div className="split-col left-col">
                    <div className="col-content">
                        <h3>List Your Workers</h3>
                        <p className="col-tagline">Turn Your Idle Workforce Into Revenue.</p>
                        <ul className="benefit-list">
                            <li>
                                <strong>Employee Retention:</strong> Keep your best employees engaged and earning during slow periods
                            </li>
                            <li>
                                <strong>Additional Revenue:</strong> Monetize idle staff by turning fixed payroll costs into variable revenue streams.
                            </li>
                        </ul>
                        <a href="/coming-soon" className="btn btn-secondary">List Workers</a>
                    </div>
                </div>

                {/* Right Column */}
                <div className="split-col right-col">
                    <div className="col-content">
                        <h3>Find Workers</h3>
                        <p className="col-tagline">Find Vetted Pros Ready to Work in Hours.</p>
                        <ul className="benefit-list">
                            <li>
                                <strong>Quality Workers:</strong> Access to the most skilled employees from reputable peer companies.
                            </li>
                            <li>
                                <strong>On-Demand Access:</strong> Get skilled pros for both short-term projects and long-term labor augmentation.
                            </li>
                        </ul>
                        <a href="/coming-soon" className="btn btn-primary">Find Workers</a>
                    </div>
                </div>
            </div>

            <div className="center" style={{marginTop: '40px'}}>
                <p className="highlight-text" style={{maxWidth: '900px', margin: '0 auto'}}>Companies can list workers during slow periods and find workers when business picks up, maximizing flexibility.</p>
            </div>
        </div>
      </section>

      {/* Flexibility/Features Section */}
      <section className="flexibility" id="who-its-for">
        <div className="container">
            <div className="section-header center">
                <h2>Total Workforce Flexibility</h2>
            </div>

            <div className="features-grid">
                <div className="feature-card card-blue">
                    <div className="icon-box">
                        <span className="material-symbols-outlined" style={{fontSize: '48px'}}>engineering</span>
                    </div>
                    <h3>Vetted Quality</h3>
                    <p>Every Worker on SmartBench is currently in demand for their skills. No random gig workers.</p>
                </div>

                <div className="feature-card">
                    <div className="icon-box">
                        <span className="material-symbols-outlined" style={{fontSize: '48px'}}>bolt</span>
                    </div>
                    <h3>Instant Deployment</h3>
                    <p>Fill gaps in hours, not days. Scale like a union contractor.</p>
                </div>

                <div className="feature-card card-orange">
                    <div className="icon-box">
                        <span className="material-symbols-outlined" style={{fontSize: '48px'}}>savings</span>
                    </div>
                    <h3>Cost Control</h3>
                    <p>Unbillable hours are the silent killer of construction margins. Turn fixed payroll into variable revenue.</p>
                </div>
            </div>
        </div>
      </section>

      {/* Union Advantage Section */}
      <section className="union-advantage">
        <div className="container">
            <div className="advantage-content center">
                <h2>For Decades, Union Contractors have had an Unfair Advantage.</h2>
                <p className="lead-text" style={{color: 'var(--text-light)'}}>We have combined the best aspects of a hiring hall and union bench, made it better, and removed the red tape.</p>
            </div>
        </div>
      </section>

      {/* Final CTA Section */}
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
