import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { FaqAccordion } from "../_components/FaqAccordion";
import "../styles/styles.css"; // Ensure styles are applied

export const metadata: Metadata = {
  title: "How SmartBench Works | Construction Labor Marketplace",
  description: "See how SmartBench connects construction companies with vetted workers for short-term and long-term labor augmentation.",
};

const faqs = [
  { q: "Where does SmartBench operate?", a: "SmartBench is launching first in Minnesota and Wisconsin. Shortly after, we will expand nationwide. Join our mailing list to get updates about locations we operate in." },
  { q: "How fast can I hire a worker?", a: "Depending on the project location and availability of workers, your worker could arrive in as little as one hour." },
  { q: "How do I hire a worker?", a: "SmartBench makes finding skilled construction workers fast and easy. Just create an account and you will have access to our marketplace of skilled workers who can fill your needs on demand. You can search workers based on specific skills you need on your job." },
  { q: "Is there a minimum length of time I can hire a worker for?", a: "Our platform has a minimum requirement of 4 hours. But, we have customized SmartBench to allow employers to make their own rules. When you search the marketplace, set the number of hours or days you are looking for and local results will appear." },
  { q: "How do I list my worker on the marketplace?", a: "SmartBench makes listing your employees fast and easy. Just create an account and connect your Stripe Account to receive payment. Then, create a profile including work experience, skill assessments, valid certifications, and hourly rate. After you list your employee, they will be available on the marketplace for others to search." },
  { q: "What trades and roles do you offer?", a: "Unlike most Temp Agencies that may offer general labor for construction, SmartBench offers highly skilled workers in all the common trades of construction. If you're an Electrician looking for help, we offer Electrician Helpers through Journeyman with specific skills within the electrical trade. Please take a look at our Trades page for a complete list of trades and roles we offer." },
  { q: "What safeguards do you offer to ensure a worker is skilled and reliable?", a: "We use multiple safeguards including worker ratings, on-time and cancellation tracking, automated reminders, GPS, and a built in time clock. We offer the ability for company owners to offer a zero risk trial period for their workers. Some may decline, while others may offer an hour or two. Depending on these settings, if a worker has over-exaggerated skills, you can send them home at no cost." },
  { q: "How do you vet workers?", a: "Workers on the SmartBench platform are already vetted employees at your peer companies. Each worker completes a profile including work history, skill assessments, and valid certifications. You can view this information prior to hiring the worker. In addition, as workers complete assignments, their performance is tracked using ratings, feedback, on-time metrics, and other platform data." },
  { q: "How do you vet companies?", a: "At the time of signup, we confirm that the company exists and their license is valid. Each company completes a profile including an area to upload license and insurance. You can view this information prior to hiring a worker." },
  { q: "What makes SmartBench the best option for construction labor?", a: "Everyone knows that the best workers in construction are already employed. In between jobs, they find work fast. That is why Temp Agencies typically do not work well for construction. SmartBench is the only network of skilled, already employed, workers. This means you are getting access to real pro's already in demand for their skills. You can get workers in as fast as an hour, use a dashboard to manage and track workers, and build a trusted roster of possible repeat workers." },
  { q: "What about risk and safety?", a: "Temp Agencies hire workers, then lease them out to companies. At the most basic level, SmartBench allows each participating company to lease their idle employees just like a Temp Agency. We provide the platform that connects participating companies and make it easy to verify each other's credentials." },
  { q: "How do timekeeping, billing, and reporting work?", a: "Workers clock in and out using our application. You review and approve hours, then receive one consolidated invoice. Our reporting tools let you audit hours, manage your workforce spend and/or income, and monitor your rosters." },
  { q: "Do I have to file the workers' taxes or payroll when I hire a worker?", a: "No, the workers regular employer takes care of all the taxes and payroll." },
  { q: "What happens if the worker doesn't show up?", a: "You can hire a replacement worker using our platform. Additionally, you can mark this as a 'no show' on that specific worker's profile. This can lead to the worker getting blacklisted from the our platform." },
];

export default function Page() {
  return (
    <>
      <NavBar activePage="how-it-works" />

      {/* Hero Section */}
      <section className="hero">
          <div className="container hero-content">
              <h1>I'll Scratch Your Back <br /><span>If You Scratch Mine.</span></h1>
              <p className="hero-sub">Lending &amp; Borrowing Employees is typically only done by companies that already know each
                  other.</p>
              <p className="hero-desc">SmartBench expands these possibilities.</p>
              <div className="hero-cta">
                  <a href="/coming-soon" className="btn btn-primary btn-large">Get Started</a>
              </div>
          </div>
      </section>

      {/* Timeline Section */}
      <section className="timeline-section" style={{padding: '100px 0', backgroundColor: 'white'}}>
          <div className="container">
              <div className="section-header center">
                  <h2>How it Works</h2>
              </div>

              <div className="timeline-grid">
                  <div className="feature-card card-blue timeline-card">
                      <div className="step-number">1</div>
                      <h3>As The Workers Employer, You Set The Terms</h3>
                      <p>You set the hourly rate, lunch/break policy, and cancelation policy for your workers.</p>
                  </div>

                  <div className="feature-card card-grey timeline-card">
                      <div className="step-number">2</div>
                      <h3>List Your Idle Workers</h3>
                      <p>When your workers are idle, use our marketplace to list your workers.</p>
                  </div>

                  <div className="feature-card card-white timeline-card">
                      <div className="step-number">3</div>
                      <h3>Businesses Who Need Help Search, Select and Pay for Workers</h3>
                      <p>SmartBench holds the money in escrow.</p>
                  </div>

                  <div className="feature-card card-orange timeline-card">
                      <div className="step-number">4</div>
                      <h3>Worker Fills the Shift.</h3>
                      <p>At completion of the shift, and upon approval of the timesheet, payment for the worker is
                          released daily.</p>
                  </div>
              </div>
          </div>
      </section>

      {/* Workforce Management Section */}
      <section className="workforce-management" style={{padding: '100px 0', backgroundColor: '#f3f4f6'}}>
          <div className="container center">
              <div className="management-content" style={{maxWidth: '900px', margin: '0 auto', marginBottom: '3rem'}}>
                  <h2>Workforce Management, Made Smarter</h2>
                  <p className="lead-text">Our dashboard helps you track your projects, workers, and invoices quickly and
                      easily.</p>
              </div>

              <div className="screenshot-container"
                  style={{maxWidth: '1000px', margin: '0 auto', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)', borderRadius: '1rem', overflow: 'hidden', border: '1px solid #E5E7EB'}}>
                  <img src="/marketing/roster-screen.png" alt="SmartBench Roster Screen"
                      style={{width: '100%', height: 'auto', display: 'block'}} />
              </div>
          </div>
      </section>

      {/* Trust Layer Section */}
      <section className="trust-layer">
          <div className="container">
              <div className="split-layout align-center">
                  <div className="content-col">
                      <h3>We Help With The Trust Layer</h3>
                      <p className="trust-description">We handle the messy parts of leasing labor so you don't have to.</p>

                      <div className="trust-grid">
                          <div className="trust-card">
                              <span className="material-symbols-outlined">shield</span>
                              <h3>Insurance Verification</h3>
                              <p>See insurance documents before you book a worker.</p>
                          </div>
                          <div className="trust-card">
                              <span className="material-symbols-outlined">gpp_good</span>
                              <h3>Non-Solicitation</h3>
                              <p>To prevent extra-curricular discussions.</p>
                          </div>
                          <div className="trust-card">
                              <span className="material-symbols-outlined">lock</span>
                              <h3>Secure Payments</h3>
                              <p>Stripe escrow style payments protect both sides.</p>
                          </div>
                          <div className="trust-card">
                              <span className="material-symbols-outlined">star</span>
                              <h3>Rating System</h3>
                              <p>Transparent performance reviews after each job.</p>
                          </div>
                      </div>
                  </div>

                  <div className="visual-col">
                      <div className="trust-visual-container">
                          <div className="visual-circle circle-1"></div>
                          <div className="visual-circle circle-2"></div>
                          <div className="visual-circle circle-3"></div>
                          <span className="material-symbols-outlined shield-center">shield</span>

                          <div className="floating-label label-payments">
                              <span className="material-symbols-outlined" style={{color: '#10B981'}}>payments</span>
                              Payments
                          </div>
                          <div className="floating-label label-contracts">
                              <span className="material-symbols-outlined"
                                  style={{color: 'var(--secondary-color)'}}>description</span>
                              Contracts
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      </section>

      {/* Fill The Gaps Section */}
      <section className="fill-gaps-section" style={{padding: '100px 0', backgroundColor: 'white'}}>
          <div className="container center">
              <h2 style={{marginBottom: '3rem'}}>Fill the Gaps when your employees:</h2>

              <div className="gaps-list" style={{display: 'inline-block', textAlign: 'left', marginBottom: '3rem'}}>
                  <div style={{display: 'flex', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                      <span className="material-symbols-outlined" style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
                      Call in Sick
                  </div>
                  <div style={{display: 'flex', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                      <span className="material-symbols-outlined" style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
                      Have PTO
                  </div>
                  <div style={{display: 'flex', alignItems: 'center', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                      <span className="material-symbols-outlined" style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
                      Need Paid Family and Medical Leave (PFML)
                  </div>
              </div>

              <h3 style={{color: 'var(--primary-color)', maxWidth: '800px', margin: '0 auto'}}>
                  Or, anytime an extra set of skilled hands would help.
              </h3>
          </div>
      </section>

      {/* FAQ Section */}
      <section className="faq-section">
          <div className="container">
              <div className="section-header center" style={{marginBottom: '4rem'}}>
                  <h2>Frequently Asked Questions</h2>
              </div>
              <FaqAccordion items={faqs} />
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
