"use client";

import Link from "next/link";
import "../styles/contact-us.css";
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
                    <a href="/contact-us" className="active">Contact Us</a>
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
            <h1>What's On Your Mind?<br /><span>We're Here To Help!</span></h1>
        </div>
    </section>

    {/* Contact Content */}
    <section className="contact-section">
        <div className="container contact-container">
            <div className="contact-grid">
                {/* Contact Form */}
                <div className="contact-form-wrapper">
                    <h2 style={{marginBottom: '24px', fontSize: '1.75rem'}}>Send us a message</h2>
                    <form action="https://api.web3forms.com/submit" method="POST" id="contact-form">
                        <input type="hidden" name="access_key" value="654f5e52-274b-402e-b326-dedcb10f2a5f" />
                        <input type="hidden" name="from_name" value="SmartBench Contact Us" />
                        <div className="form-group">
                            <label htmlFor="name">Name *</label>
                            <input type="text" id="name" name="name" placeholder="John Doe" required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="email">Email *</label>
                            <input type="email" id="email" name="email" placeholder="you@email.com" required />
                        </div>
                        <div className="form-group">
                            <label htmlFor="phone">Phone</label>
                            <input type="tel" id="phone" name="phone" placeholder="555-123-4567" />
                        </div>
                        <div className="form-group">
                            <label htmlFor="message">Message *</label>
                            <textarea id="message" name="message" rows={5} placeholder="Type your message here..."
                                required></textarea>
                        </div>
                        <button type="submit" className="btn btn-primary" style={{width: '100%'}}>Send Message</button>
                    </form>
                    <div id="contact-success" className="form-success">
                        Thank you! Your message has been sent successfully. We'll get back to you soon.
                    </div>
                </div>
            </div>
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
