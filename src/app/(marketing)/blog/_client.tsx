"use client";
import { useState } from "react";

const allPosts = [
  { href: "/blog/hidden-cost-idle-employees-construction", category: "management featured", badge: "Workforce Management", title: "Hidden Cost of Idle Employees", date: "June 24, 2026", read: "5 min read" },
  { href: "/blog/reduce-labor-costs-construction-without-layoffs", category: "management companies", badge: "Workforce Management", title: "Reduce Labor Costs Without Layoffs", date: "June 23, 2026", read: "6 min read" },
  { href: "/blog/losing-good-workers-construction-cost", category: "staffing companies", badge: "Construction Staffing", title: "Why Losing Good Workers Costs More", date: "June 20, 2026", read: "4 min read" },
  { href: "/blog/feast-or-famine-construction-cycle", category: "management featured", badge: "Workforce Management", title: "Feast or Famine Construction Cycle", date: "June 18, 2026", read: "7 min read" },
  { href: "/blog/scale-like-union-contractor-without-union", category: "companies", badge: "For Companies", title: "Scale Like a Union Contractor", date: "June 15, 2026", read: "5 min read" },
  { href: "/blog/smartbench-vs-temp-agency", category: "staffing featured", badge: "Construction Staffing", title: "Why SmartBench Is Not a Temp Agency", date: "June 10, 2026", read: "4 min read" },
  { href: "/blog/problem-with-construction-temp-agencies", category: "companies staffing", badge: "For Companies", title: "The Problem With Construction Temp Agencies", date: "June 05, 2026", read: "8 min read" },
];

const tabs = [
  { key: "all", label: "All" },
  { key: "featured", label: "Featured" },
  { key: "staffing", label: "Construction Staffing" },
  { key: "management", label: "Workforce Management" },
  { key: "companies", label: "For Companies" },
];

export function BlogClient() {
  const [activeTab, setActiveTab] = useState("all");
  const filtered = activeTab === "all" ? allPosts : allPosts.filter((p) => p.category.includes(activeTab));

  return (
    <section style={{ padding: "60px 0 100px", backgroundColor: "white" }}>
      <div className="container">
        <h2 style={{ textAlign: "center", fontSize: "2rem", color: "var(--secondary-color)", marginBottom: "2rem" }}>Latest Posts</h2>

        {/* Tabs */}
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center", marginBottom: "3rem" }}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                padding: "8px 18px",
                borderRadius: "9999px",
                border: "1px solid",
                borderColor: activeTab === tab.key ? "var(--secondary-color)" : "#E5E7EB",
                backgroundColor: activeTab === tab.key ? "var(--secondary-color)" : "white",
                color: activeTab === tab.key ? "white" : "var(--text-light)",
                fontWeight: 500,
                fontSize: "0.875rem",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Cards Grid */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px,1fr))", gap: "28px" }}>
          {filtered.map((post) => (
            <a
              key={post.href}
              href={post.href}
              style={{ textDecoration: "none", borderRadius: "1rem", border: "1px solid #E5E7EB", overflow: "hidden", transition: "all 0.25s ease", display: "flex", flexDirection: "column", backgroundColor: "white" }}
            >
              <div style={{ height: "180px", backgroundColor: "#F3F4F6", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
                <span className="material-symbols-outlined" style={{ fontSize: "56px", color: "#D1D5DB" }}>article</span>
                <span style={{ position: "absolute", top: "12px", left: "12px", backgroundColor: "var(--primary-color)", color: "white", fontSize: "0.7rem", fontWeight: 700, padding: "3px 10px", borderRadius: "4px", textTransform: "uppercase", letterSpacing: "0.05em" }}>{post.badge}</span>
              </div>
              <div style={{ padding: "20px 22px" }}>
                <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--secondary-color)", marginBottom: "0.75rem", lineHeight: 1.4 }}>{post.title}</h3>
                <div style={{ display: "flex", gap: "8px", fontSize: "0.8rem", color: "var(--text-light)" }}>
                  <span>{post.date}</span><span>•</span><span>{post.read}</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
