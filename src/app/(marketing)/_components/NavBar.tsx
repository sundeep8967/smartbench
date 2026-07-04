"use client";

import { useEffect, useState } from "react";

interface NavBarProps {
  activePage?: "how-it-works" | "who-its-for" | "contact-us";
}

export function NavBar({ activePage }: NavBarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header id="navbar" className={scrolled ? "scrolled" : ""}>
      <div className="container nav-container">
        <div className="logo-area">
          <a href="/">
            <img src="/marketing/logo-wide.png" alt="SmartBench Logo" className="logo" />
          </a>
        </div>

        <button
          className="hamburger-menu"
          id="hamburger-btn"
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span className="material-symbols-outlined">
            {menuOpen ? "close" : "menu"}
          </span>
        </button>

        <div className={`nav-menu${menuOpen ? " active" : ""}`} id="nav-menu">
          <nav className="nav-links">
            <a href="/how-it-works" className={activePage === "how-it-works" ? "active" : ""}>
              How It Works
            </a>
            <a href="/who-its-for" className={activePage === "who-its-for" ? "active" : ""}>
              Who It's For
            </a>
            <a href="/contact-us" className={activePage === "contact-us" ? "active" : ""}>
              Contact Us
            </a>
          </nav>

          <div className="auth-actions">
            <a href="/coming-soon" className="login-link">Log In</a>
            <a href="/coming-soon" className="btn btn-secondary">List Workers</a>
            <a href="/coming-soon" className="btn btn-primary">Find Workers</a>
          </div>
        </div>
      </div>
    </header>
  );
}
