"use client";

import Link from "next/link";
import "../styles/who-its-for.css";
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
                    <a href="/who-its-for" className="active">Who It’s For</a>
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
                <h2 style={{fontSize: '3rem', marginBottom: '2rem'}}>Whether you’re a <span>General or a Trade
                        Contractor</span>,<br />
                    From Carpentry & Flooring to HVAC & Electrical,<br />
                    <span>We’ve got you covered.</span>
                </h2>
            </div>

            <div className="trades-grid">
                {/* Card 1: Carpentry */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-1"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">carpenter</span>
                        <h3>Carpentry</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>

                {/* Card 2: Flooring */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-2"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">grid_view</span>
                        <h3>Flooring</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>

                {/* Card 3: HVAC */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-3"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">hvac</span>
                        <h3>HVAC</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>

                {/* Card 4: Electrical */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-4"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">electrical_services</span>
                        <h3>Electrical</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>

                {/* Card 5: Plumbing */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-5"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">plumbing</span>
                        <h3>Plumbing</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>

                {/* Card 6: Painting */}
                <div className="trade-card">
                    <div className="trade-bg trade-bg-6"></div>
                    <div className="trade-content">
                        <span className="material-symbols-outlined trade-icon">format_paint</span>
                        <h3>Painting</h3>
                        <a href="/coming-soon" className="find-link">Find Workers <span
                                className="material-symbols-outlined">arrow_forward</span></a>
                    </div>
                </div>
            </div>

            <div className="see-all-container">
                <a href="/coming-soon" className="find-link blue">See all Trades <span
                        className="material-symbols-outlined">arrow_forward</span></a>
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
                {/* Left Column: Intro */}
                <div className="content-col">
                    <h2 style={{textAlign: 'left', marginBottom: '1.5rem'}}>Getting started on your own is
                        tough.</h2>
                    <p className="lead-text" style={{margin: '0', textAlign: 'left', maxWidth: '500px'}}>Life is great when
                        you’re busy, but challenging when you’re not. We’ve created a better solution.</p>
                </div>

                {/* Right Column: Slow/Busy */}
                <div className="content-col">
                    <div className="benefit-block slow">
                        <h3 style={{color: 'var(--secondary-color)', marginBottom: '0.5rem'}}>When you’re slow</h3>
                        <p style={{margin: '0'}}>List yourself in the marketplace to help fellow companies and to keep
                            earning.</p>
                    </div>
                    <div className="benefit-block busy">
                        <h3 style={{color: 'var(--secondary-color)', marginBottom: '0.5rem'}}>When you’re busy</h3>
                        <p style={{margin: '0'}}>Scale like a union contractor with access to the most skilled employees
                            from reputable peer companies.</p>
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
                {/* Left Column: Slow */}
                <div className="split-col left-col card-orange-fill">
                    <div className="col-content">
                        <h3>When you’re slow</h3>
                        <p className="col-tagline no-border-tagline">Retain your talent without the overhead. Don't let a
                            schedule gap force you to lay off good workers.</p>
                    </div>
                </div>

                {/* Right Column: Busy */}
                <div className="split-col right-col">
                    <div className="col-content">
                        <h3>When you’re busy</h3>
                        <p className="col-tagline no-border-tagline">Bid with confidence, not caution. Say yes to larger
                            projects without the risk of permanent hires.</p>
                    </div>
                </div>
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
