import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "The Ultimate Guide to Construction Workforce Management Software | SmartBench",
  description: "A comprehensive guide to construction workforce management: the feast-or-famine cycle, how modern WFM software has evolved, and how SmartBench reinvents labor management for contractors.",
  alternates: { canonical: "https://smartbench.com/construction-workforce-management-software/" },
  openGraph: {
    title: "Construction Workforce Management Software Guide | SmartBench",
    description: "A comprehensive guide to construction workforce management.",
    url: "https://smartbench.com/construction-workforce-management-software/",
    type: "article",
  },
};

const chapters = [
  { id: "what-is-wfm", title: "What Is Construction Workforce Management?" },
  { id: "feast-or-famine", title: "The Feast or Famine Challenge" },
  { id: "evolution", title: "The Evolution of WFM Software" },
  { id: "enter-smartbench", title: "Enter SmartBench" },
  { id: "metrics", title: "Essential WFM Metrics" },
  { id: "practices", title: "Core WFM Practices" },
];

const metrics = [
  { id: "1", title: "Workforce Utilization Rate", desc: "The percentage of your billable workforce hours versus total paid hours. Industry-leading contractors target 85–92% utilization. Every point below that is pure overhead loss." },
  { id: "2", title: "The Rookie Ratio", desc: "The ratio of experienced workers to new hires on any project. High rookie ratios slow productivity, increase rework, and raise safety risk. Peer-to-peer labor borrowing lets you maintain an optimal ratio by filling gaps with experienced workers." },
  { id: "3", title: "Forecasting Accuracy", desc: "How accurately you predict labor needs 30, 60, and 90 days out. Contractors who forecast accurately waste fewer hours on reactive staffing and overpayment." },
  { id: "4", title: "Attrition by Role and Tenure", desc: "Tracking which roles and tenure bands have the highest turnover. If you consistently lose journeymen at the 2-year mark, that's a data point that should drive compensation and scheduling policy." },
];

const practiceItems = [
  { id: "1", title: "Solving the Labor Shortage Instantly with 3 Booking Types", desc: "SmartBench offers three booking durations: same-day (1–3 hours deployment), short-term (days to weeks), and long-term (months). Each solves a different workforce gap scenario." },
  { id: "2", title: "Time Tracking, Verification, and Tacit Consent", desc: "Workers clock in and out using the SmartBench GPS timeclock app. Timesheets are submitted automatically and approved by the borrower. If the borrower doesn't dispute within 4 hours, the timesheet is auto-approved — protecting the lender from payment delays." },
  { id: "3", title: "Absolute Financial Control and Security", desc: "Booking fees are held in Stripe escrow. No money moves until both parties agree the work is complete. Pre-authorized overtime prevents surprise charges. Late cancellation policies protect both sides." },
  { id: "4", title: "Compliance, Safety, and Insurance Gates", desc: "SmartBench requires that all listed companies are KYB-verified and carry valid insurance. Insurance documents, OSHA certifications, and trade licenses are displayed at checkout — before any commitment is made." },
  { id: "5", title: "Trust, Verification, and The 4-Hour Trial Period", desc: "Borrowers have a 4-hour trial window after deployment to evaluate the worker. If expectations aren't met, the booking can be cancelled within that window. This protects both sides and establishes trust in the marketplace." },
  { id: "6", title: "Anti-Poaching and Reputation Tracking", desc: "Non-solicitation agreements are baked into every booking. Ratings and review data build a reputation layer that rewards high-performing companies with better access to the network." },
];

export default function ConstructionWFMSoftwarePage() {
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
                { "@type": "ListItem", "position": 2, "name": "Workforce Management Software", "item": "https://smartbench.com/construction-workforce-management-software/" }
              ]
            }
          ]),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container hero-content" style={{ textAlign: "center" }}>
          <h1>The Ultimate Guide to <br/>Construction Workforce Management Software</h1>
          <p className="hero-paragraph" style={{ maxWidth: "800px", margin: "0 auto" }}>
            How SmartBench is Revolutionizing the Industry
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "8px", marginTop: "1.5rem", fontSize: "0.85rem", color: "rgba(255,255,255,0.7)" }}>
            <span>SmartBench Editorial Staff</span><span>•</span><span>June 2026</span><span>•</span><span>20 min read</span>
          </div>
        </div>
      </section>

      <main className="page-section bg-white" style={{ paddingBottom: "120px" }}>
        <div className="container">
          <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: "60px", alignItems: "start" }}>

            <aside style={{ position: "sticky", top: "2rem", backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: "1rem", padding: "28px" }}>
              <h3 style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--secondary-color)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "1rem" }}>Guide Chapters</h3>
              <nav style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {chapters.map((ch) => (
                  <a key={ch.id} href={`#${ch.id}`} style={{ fontSize: "0.875rem", color: "var(--text-light)", textDecoration: "none", padding: "6px 0", borderBottom: "1px solid #E5E7EB", lineHeight: 1.4, fontWeight: 500 }}>{ch.title}</a>
                ))}
              </nav>
              <div style={{ marginTop: "1.5rem", padding: "16px", backgroundColor: "var(--primary-color)", borderRadius: "0.75rem", textAlign: "center" }}>
                <a href="/coming-soon" style={{ color: "white", fontWeight: 700, textDecoration: "none", fontSize: "0.9rem" }}>Try SmartBench →</a>
              </div>
            </aside>

            <article>

              <section id="what-is-wfm" style={{ marginBottom: "4rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>What is Construction Workforce Management?</h2>
                <p style={{ fontSize: "1.1rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  Construction workforce management (WFM) is the discipline of ensuring the right people, with the right skills, are available at the right place and time — while controlling the cost of that labor.
                </p>
                <h3 style={{ fontSize: "1.2rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>Workforce Planning vs. Workforce Management</h3>
                <p style={{ fontSize: "1.05rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  <strong>Workforce planning</strong> is strategic: how many people, with what skills, will we need for the next 30–90 days? <strong>Workforce management</strong> is operational: ensuring those people show up, work safely, get paid correctly, and deliver on the project plan.
                </p>
                <h3 style={{ fontSize: "1.2rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>The Core Components of Construction WFM</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "1.5rem" }}>
                  {["Labor forecasting & planning","Scheduling & dispatch","Time tracking & attendance","Payroll & compliance","Safety compliance & certifications","Contractor & subcontractor management","Labor cost control","Workforce analytics"].map((item) => (
                    <div key={item} style={{ display: "flex", alignItems: "center", gap: "8px", backgroundColor: "#F9FAFB", border: "1px solid #E5E7EB", borderRadius: "0.5rem", padding: "10px 14px" }}>
                      <span className="material-symbols-outlined" style={{ fontSize: "16px", color: "var(--primary-color)" }}>check_circle</span>
                      <span style={{ fontSize: "0.875rem", color: "var(--secondary-color)", fontWeight: 500 }}>{item}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section id="feast-or-famine" style={{ marginBottom: "4rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>The Great Construction Challenge: The &ldquo;Feast or Famine&rdquo; Cycle</h2>
                <p style={{ fontSize: "1.1rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  The single greatest workforce management challenge in construction isn&apos;t managing people — it&apos;s managing the unpredictable volume swings that make consistent employment nearly impossible.
                </p>
                <h3 style={{ fontSize: "1.2rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>The Silent Killer: Unbillable Hours and Idle Time</h3>
                <blockquote style={{ borderLeft: "4px solid var(--primary-color)", backgroundColor: "#FFF7ED", padding: "20px 24px", borderRadius: "0 0.75rem 0.75rem 0", marginBottom: "1.5rem" }}>
                  <p style={{ fontSize: "1.05rem", color: "var(--secondary-color)", lineHeight: 1.7, margin: 0, fontStyle: "italic" }}>&ldquo;A skilled tradesperson earning $35/hour with a 40% labor burden costs $390 per idle day. Five workers idle for a week is nearly $10,000 in unrecoverable overhead.&rdquo;</p>
                </blockquote>
                <h3 style={{ fontSize: "1.2rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>The Crushing Cost of Employee Turnover</h3>
                <p style={{ fontSize: "1.05rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  When contractors face a project gap, the typical response is layoffs. But each layoff can cost $5,000–$15,000 in recruitment, onboarding, and productivity loss when the next project starts. The math is brutal: it&apos;s often cheaper to find productive work for your idle team than to lay them off.
                </p>
                <h3 style={{ fontSize: "1.2rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>The Four-Year Tenure Cliff</h3>
                <p style={{ fontSize: "1.05rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  Industry data shows construction worker attrition spikes at approximately the 4-year mark. Workers who have survived multiple feast-or-famine cycles long enough to see better opportunities elsewhere begin to leave. The contractors who retain workers through scheduling consistency and wage stability compound the most labor advantage.
                </p>
              </section>

              <section id="evolution" style={{ marginBottom: "4rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>The Evolution of Construction Workforce Management Software</h2>
                <div style={{ display: "flex", flexDirection: "column", gap: "24px", marginBottom: "1.5rem" }}>
                  {[
                    { phase: "Phase 1", title: "The Spreadsheet Era", desc: "Most contractors still manage their workforce with Excel. It works at small scale but fails under complex multi-project, multi-trade environments. Version conflicts, manual errors, and no real-time visibility are the defining limitations." },
                    { phase: "Phase 2", title: "Internal Resource Tracking Software", desc: "Platforms like Procore, Buildforce, and similar tools introduced digital scheduling and resource tracking. But they solve internal visibility — they don&apos;t solve the labor shortage when you simply don&apos;t have enough people." },
                    { phase: "Phase 3", title: "The Elastic Workforce and Labor Marketplaces", desc: "The most innovative shift is from managing what you have to accessing what you need. Peer-to-peer labor marketplaces like SmartBench allow contractors to dynamically expand and contract their workforce without traditional hiring and firing cycles." },
                  ].map((item) => (
                    <div key={item.phase} className="problem-card bg-light">
                      <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary-color)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "0.5rem" }}>{item.phase}</div>
                      <h3 style={{ fontSize: "1.15rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>{item.title}</h3>
                      <p style={{ fontSize: "1rem", color: "var(--text-light)", margin: 0, lineHeight: 1.7 }}>{item.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section id="enter-smartbench" style={{ marginBottom: "4rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>Enter SmartBench: Reinventing Construction Workforce Management</h2>
                <p style={{ fontSize: "1.1rem", color: "var(--text-light)", lineHeight: 1.8, marginBottom: "1.5rem" }}>
                  SmartBench is not traditional WFM software. It is a peer-to-peer B2B construction labor marketplace built specifically for licensed contractors. Every user is both a potential borrower and a potential lender — creating a dynamic, two-sided ecosystem for construction labor.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
                  {[
                    { title: "For the Lender: Monetizing the Bench", desc: "When your workers are idle due to project gaps, weather, or permit delays, list them on SmartBench. You set the rate, the booking type, and the terms. You earn B2B revenue to offset payroll costs. You recall your workers the moment your project resumes." },
                    { title: "For the Borrower: Scaling with Zero Payroll Burden", desc: "When you need workers fast — same-day, short-term, or long-term — browse the marketplace. You see insurance documents, licenses, and certifications before booking. You pay a single invoice. The lending contractor handles all payroll and compliance." },
                  ].map((item) => (
                    <div key={item.title} style={{ border: "1px solid #E5E7EB", borderRadius: "1rem", padding: "28px", backgroundColor: "white" }}>
                      <h3 style={{ fontSize: "1.1rem", color: "var(--secondary-color)", marginBottom: "0.75rem" }}>{item.title}</h3>
                      <p style={{ fontSize: "1rem", color: "var(--text-light)", margin: 0, lineHeight: 1.7 }}>{item.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section id="metrics" style={{ marginBottom: "4rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>Essential Workforce Management Metrics You Must Track</h2>
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  {metrics.map((m) => (
                    <div key={m.id} className="problem-card bg-light">
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "0.75rem" }}>
                        <div style={{ width: "28px", height: "28px", borderRadius: "50%", backgroundColor: "var(--primary-color)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontSize: "0.8rem", fontWeight: 700, flexShrink: 0 }}>{m.id}</div>
                        <h3 style={{ margin: 0, fontSize: "1.1rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif" }}>{m.title}</h3>
                      </div>
                      <p style={{ fontSize: "1rem", color: "var(--text-light)", margin: 0, lineHeight: 1.7 }}>{m.desc}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section id="practices" style={{ marginBottom: "2rem" }}>
                <h2 style={{ fontSize: "1.75rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif", marginBottom: "1rem" }}>Core WFM Practices Enhanced by SmartBench</h2>
                <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                  {practiceItems.map((p) => (
                    <div key={p.id} style={{ border: "1px solid #E5E7EB", borderRadius: "1rem", padding: "24px", backgroundColor: "white" }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                        <div style={{ width: "28px", height: "28px", borderRadius: "50%", backgroundColor: "var(--secondary-color)", display: "flex", alignItems: "center", justifyContent: "center", color: "white", fontSize: "0.8rem", fontWeight: 700, flexShrink: 0, marginTop: "2px" }}>{p.id}</div>
                        <div>
                          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.1rem", color: "var(--secondary-color)", fontFamily: "'Oswald', sans-serif" }}>{p.title}</h3>
                          <p style={{ fontSize: "1rem", color: "var(--text-light)", margin: 0, lineHeight: 1.7 }}>{p.desc}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

            </article>
          </div>
        </div>
      </main>

      <section className="final-cta-section">
        <div className="container">
          <div className="cta-card cta-final">
            <div className="cta-final-border-accent" />
            <div className="cta-final-layout">
              <div className="cta-final-text">
                <h2>Ready to Modernize Your Workforce Management?</h2>
                <p>Join the SmartBench network and start managing labor like the most forward-thinking contractors in the industry.</p>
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
