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
                    <a href="/how-it-works">How It Works</a>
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
            <h1>Construction is volatile. <br /><span>Your workforce shouldn’t be.</span></h1>
            <p className="hero-sub">SmartBench is a marketplace designed to solve the Feast or Famine labor cycle in
                construction.</p>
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
                    <p className="lead-text">You know the drill. One month you’re turning away work because you’re
                        short-staffed; the next month you’re paying employees to sweep the shop just to keep them on
                        payroll.</p>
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
                                <strong>Employee Retention:</strong> Keep your best employees engaged and earning during
                                slow periods
                            </li>
                            <li>
                                <strong>Additional Revenue:</strong> Monetize idle staff by turning fixed payroll costs
                                into variable revenue streams.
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
                                <strong>Quality Workers:</strong> Access to the most skilled employees from reputable
                                peer companies.
                            </li>
                            <li>
                                <strong>On-Demand Access:</strong> Get skilled pros for both short-term projects and
                                long-term labor augmentation.
                            </li>
                        </ul>
                        <a href="/coming-soon" className="btn btn-primary">Find Workers</a>
                    </div>
                </div>
            </div>

            <div className="center" style={{marginTop: '40px'}}>
                <p className="highlight-text" style={{maxWidth: '900px', margin: '0 auto'}}>Companies can list workers during
                    slow periods and find workers when business picks up, maximizing flexibility.</p>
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
                    <p>Unbillable hours are the silent killer of construction margins. Turn fixed payroll into variable
                        revenue.</p>
                </div>
            </div>
        </div>
    </section>

    {/* Union Advantage Section */}
    <section className="union-advantage">
        <div className="container">
            <div className="advantage-content center">
                <h2>For Decades, Union Contractors have had an Unfair Advantage.</h2>
                <p className="lead-text" style={{color: 'var(--text-light)'}}>We have combined the best aspects of a hiring
                    hall and union bench, made it better, and removed the red tape.</p>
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

    {/* Footer - Matched to code.html */}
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
