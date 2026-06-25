"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function Page() {
  useEffect(() => {
    const header = document.getElementById("navbar");
    const handleScroll = () => {
      if (window.scrollY > 50) header?.classList.add("scrolled");
      else header?.classList.remove("scrolled");
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const toggleMenu = () => {
    const navMenu = document.getElementById("nav-menu");
    const icon = document.querySelector("#hamburger-btn .material-symbols-outlined");
    navMenu?.classList.toggle("active");
    if (icon) icon.textContent = navMenu?.classList.contains("active") ? "close" : "menu";
  };

  return (
    <>


    {/* Navigation */}
    <header id="navbar">
        <div className="container nav-container">
            <div className="logo-area">
                <a href="/">
                    <img src="/marketing/logo-wide.png" alt="SmartBench Logo" className="logo" />
                </a>
            </div>

            <button className="hamburger-menu" id="hamburger-btn" type="button" aria-label="Toggle navigation" onClick={toggleMenu}>
                <span className="material-symbols-outlined">menu</span>
            </button>

            <div className="nav-menu" id="nav-menu">
                <nav className="nav-links">
                    <a href="/how-it-works" className="active">How It Works</a>
                    <a href="/who-its-for">Who It’s For</a>
                    <a href="/contact-us">Contact Us</a>
                </nav>

                <div className="auth-actions">
                    <a href="/coming-soon" className="login-link">Log In</a>
                    <a href="/coming-soon" className="btn btn-secondary">List Workers</a>
                    <a href="/coming-soon" className="btn btn-primary">Find Workers</a>
                </div>
            </div>
        </div>
    </header>

    {/* Hero Section */}
    <section className="hero">
        <div className="container hero-content">
            <h1>I’ll Scratch Your Back <br /><span>If You Scratch Mine.</span></h1>
            <p className="hero-sub">Lending & Borrowing Employees is typically only done by companies that already know each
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
                {/* Card 1: Blue */}
                <div className="feature-card card-blue timeline-card">
                    <div className="step-number">1</div>
                    <h3>As The Workers Employer, You Set The Terms</h3>
                    <p>You set the hourly rate, lunch/break policy, and cancelation policy for your workers.</p>
                </div>

                {/* Card 2: Grey */}
                <div className="feature-card card-grey timeline-card">
                    <div className="step-number">2</div>
                    <h3>List Your Idle Workers</h3>
                    <p>When your workers are idle, use our marketplace to list your workers.</p>
                </div>

                {/* Card 3: White */}
                <div className="feature-card card-white timeline-card">
                    <div className="step-number">3</div>
                    <h3>Businesses Who Need Help Search, Select and Pay for Workers</h3>
                    <p>SmartBench holds the money in escrow.</p>
                </div>

                {/* Card 4: Orange */}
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
                    <p className="trust-description">We handle the messy parts of leasing labor so you don’t have to.</p>

                    <div className="trust-grid">
                        {/* Card 1 */}
                        <div className="trust-card">
                            <span className="material-symbols-outlined">shield</span>
                            <h3>Insurance Verification</h3>
                            <p>See insurance documents before you book a worker.</p>
                        </div>
                        {/* Card 2 */}
                        <div className="trust-card">
                            <span className="material-symbols-outlined">gpp_good</span>
                            <h3>Non-Solicitation</h3>
                            <p>To prevent extra-curricular discussions.</p>
                        </div>
                        {/* Card 3 */}
                        <div className="trust-card">
                            <span className="material-symbols-outlined">lock</span>
                            <h3>Secure Payments</h3>
                            <p>Stripe escrow style payments protect both sides.</p>
                        </div>
                        {/* Card 4 */}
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
                <div
                    style={{display: 'flex', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                    <span className="material-symbols-outlined"
                        style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
                    Call in Sick
                </div>
                <div
                    style={{display: 'flex', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                    <span className="material-symbols-outlined"
                        style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
                    Have PTO
                </div>
                <div
                    style={{display: 'flex', alignItems: 'center', fontSize: '1.5rem', color: 'var(--secondary-color)', fontWeight: '600'}}>
                    <span className="material-symbols-outlined"
                        style={{color: 'var(--primary-color)', marginRight: '1rem', fontSize: '2rem'}}>check_circle</span>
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

            <div className="faq-accordion">
                {/* FAQ Item 1 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>Where does SmartBench operate?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>SmartBench is launching first in Minnesota and Wisconsin. Shortly after, we will expand
                            nationwide. Join our mailing list to get updates about locations we operate in.</p>
                    </div>
                </div>

                {/* FAQ Item 2 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How fast can I hire a worker?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Depending on the project location and availability of workers, your worker could arrive in as
                            little as one hour.</p>
                    </div>
                </div>

                {/* FAQ Item 3 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How do I hire a worker?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>SmartBench makes finding skilled construction workers fast and easy. Just create an account
                            and you will have access to our marketplace of skilled workers who can fill your needs on
                            demand. You can search workers based on specific skills you need on your job.</p>
                    </div>
                </div>

                {/* FAQ Item 4 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>Is there a minimum length of time I can hire a worker for?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Our platform has a minimum requirement of 4 hours. But, we have customized SmartBench to
                            allow employers to make their own rules. When you search the marketplace, set the number of
                            hours or days you are looking for and local results will appear. </p>
                    </div>
                </div>

                {/* FAQ Item 5 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How do I list my worker on the marketplace?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>SmartBench makes listing your employees fast and easy. Just create an account and connect
                            your Stripe Account to receive payment. Then, create a profile including work experience,
                            skill assessments, valid certifications, and hourly rate. After you list your employee, they
                            will be available on the marketplace for others to search.</p>
                    </div>
                </div>

                {/* FAQ Item 6 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>What trades and roles do you offer?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Unlike most Temp Agencies that may offer general labor for construction, SmartBench offers
                            highly skilled workers in all the common trades of construction. If you’re an Electrician
                            looking for help, we offer Electrician Helpers through Journeyman with specific skills
                            within the electrical trade. Please take a look at our Trades page for a complete list of
                            trades and roles we offer.</p>
                    </div>
                </div>

                {/* FAQ Item 7 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>What safeguards do you offer to ensure a worker is skilled and reliable?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>We use multiple safeguards including worker ratings, on-time and cancellation tracking,
                            automated reminders, GPS, and a built in time clock. We offer the ability for company owners
                            to offer a zero risk trial period for their workers. Some may decline, while others may
                            offer an hour or two. Depending on these settings, if a worker has over-exaggerated skills,
                            you can send them home at no cost.</p>
                    </div>
                </div>

                {/* FAQ Item 8 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How do you vet workers?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Workers on the SmartBench platform are already vetted employees at your peer companies. Each
                            worker completes a profile including work history, skill assessments, and valid
                            certifications. You can view this information prior to hiring the worker.</p>
                        <p>In addition, as workers complete assignments, their performance is tracked using ratings,
                            feedback, on-time metrics, and other platform data.</p>
                    </div>
                </div>

                {/* FAQ Item 9 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How do you vet companies?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>At the time of signup, we confirm that the company exists and their license is valid. Each
                            company completes a profile including an area to upload license and insurance. You can view
                            this information prior to hiring a worker.</p>
                    </div>
                </div>

                {/* FAQ Item 10 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>What makes SmartBench the best option for construction labor?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Everyone knows that the best workers in construction are already employed. In between jobs,
                            they find work fast. That is why Temp Agencies typically do not work well for construction.
                        </p>
                        <p>SmartBench is the only network of skilled, already employed, workers. This means you are
                            getting access to real pro’s already in demand for their skills.</p>
                        <p>You can get workers in as fast as an hour, use a dashboard to manage and track workers, and
                            build a trusted roster of possible repeat workers. </p>
                    </div>
                </div>

                {/* FAQ Item 11 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>What about risk and safety?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Temp Agencies hire workers, then lease them out to companies. At the most basic level,
                            SmartBench allows each participating company to lease their idle employees just like a Temp
                            Agency. We provide the platform that connects participating companies and make it easy to
                            verify each other’s credentials. </p>
                    </div>
                </div>

                {/* FAQ Item 12 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>How do timekeeping, billing, and reporting work?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>Workers clock in and out using our application. You review and approve hours, then receive
                            one consolidated invoice. Our reporting tools let you audit hours, manage your workforce
                            spend and/or income, and monitor your rosters.</p>
                    </div>
                </div>

                {/* FAQ Item 13 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>Do I have to file the workers' taxes or payroll when I hire a worker?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>No, the workers regular employer takes care of all the taxes and payroll</p>
                    </div>
                </div>

                {/* FAQ Item 14 */}
                <div className="faq-item">
                    <button className="faq-question">
                        <span>What happens if the worker doesn’t show up?</span>
                        <span className="material-symbols-outlined icon">expand_more</span>
                    </button>
                    <div className="faq-answer">
                        <p>You can hire a replacement worker using our platform. Additionally, you can mark this as a
                            ‘no show’ on that specific worker's profile. This can lead to the worker getting blacklisted
                            from the our platform.</p>
                    </div>
                </div>
            </div>
        </div>
    </section>

    {/* Final CTA Section (Duplicated from index.html) */}

    <section className="final-cta">
        <div className="container center">
            <h2 style={{fontSize: '2.5rem', marginBottom: '1rem'}}>Ready to stabilize your workforce?</h2>
            <p>Join our network of forward-thinking contractors who are reimaging their idle workforce.</p>
            <a href="/coming-soon" className="btn btn-primary btn-large">Join Now</a>
        </div>
    </section>

    {/* Footer */}
    {/* Footer */}
    <footer>
        <div className="container">
            <div className="footer-top">
                <div className="footer-logo">
                    <a href="/">
                        <img src="/marketing/logo-wide.png" alt="SmartBench Logo" className="logo" />
                    </a>
                </div>

                <nav className="footer-nav">
                    <a href="/how-it-works">How It Works</a>
                    <a href="/who-its-for">Who It’s For</a>
                    <a href="/contact-us">Contact Us</a>
                </nav>

                <div className="footer-social">
                    {/* Facebook */}
                    <a href="#" aria-label="Facebook">
                        <svg className="social-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                        </svg>
                    </a>
                    {/* X (Twitter) */}
                    <a href="#" aria-label="X">
                        <svg className="social-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M4 4l11.733 16h4.267l-11.733-16z M4 20l6.768-6.768 M13.232 10.768l6.768-6.768">
                            </path>
                        </svg>
                    </a>
                    {/* Instagram */}
                    <a href="#" aria-label="Instagram">
                        <svg className="social-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                            <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                        </svg>
                    </a>
                    {/* LinkedIn */}
                    <a href="#" aria-label="LinkedIn">
                        <svg className="social-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z">
                            </path>
                            <rect x="2" y="9" width="4" height="12"></rect>
                            <circle cx="4" cy="4" r="2"></circle>
                        </svg>
                    </a>
                    {/* YouTube */}
                    <a href="#" aria-label="YouTube">
                        <svg className="social-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                            <path
                                d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z">
                            </path>
                            <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"></polygon>
                        </svg>
                    </a>
                </div>
            </div>

            <div className="footer-separator"></div>

            <div className="footer-bottom">
                <p className="copyright">&copy; 2026 SmartBench. All rights reserved.</p>
                <div className="footer-legal">
                    <a href="#">Accessibility</a>
                    <a href="#">Partner Terms of Use</a>
                    <a href="#">Employer Terms of Use</a>
                    <a href="#">Privacy Policy</a>
                </div>
            </div>
        </div>
    </footer>

        </>
  );
}
