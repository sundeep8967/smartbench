"use client";

import { useState } from "react";
import { faqs, FaqItem } from "./_data";

/* ─── Types ─────────────────────────────────────────────────── */
type WorkerCard = {
  name: string;
  role: string;
  city: string;
  years: number;
  rating: number;
  shifts: number;
  avatar: string;
  specialties: string[];
  availability: { label: string; icon: string; available: boolean }[];
  rate: string;
};

// FaqItem imported from _data.ts
type CapTab = "titles" | "specialties" | "certs";

/* ─── Data ──────────────────────────────────────────────────── */
const workers: WorkerCard[] = [
  {
    name: "Jeff M.", role: "Mason", city: "Minneapolis, MN",
    years: 12, rating: 4.9, shifts: 23, avatar: "/marketing/hs-2.png",
    specialties: ["Brick", "Block", "Stone", "Repointing"],
    availability: [
      { label: "Same Day", icon: "schedule", available: false },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: true },
    ],
    rate: "$45.00",
  },
  {
    name: "Randy S.", role: "Journeyman Electrician", city: "St. Paul, MN",
    years: 9, rating: 5.0, shifts: 14, avatar: "/marketing/hs-4.png",
    specialties: ["Residential", "Commercial", "Panel Upgrades", "Low Voltage"],
    availability: [
      { label: "Same Day", icon: "schedule", available: true },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: true },
    ],
    rate: "$38.00",
  },
  {
    name: "Chris H.", role: "Finish Carpenter", city: "Milwaukee, WI",
    years: 8, rating: 4.9, shifts: 7, avatar: "/marketing/hs-1.png",
    specialties: ["Residential", "New Construction", "Remodeling", "Cabinets", "Stairs & Railing"],
    availability: [
      { label: "Same Day", icon: "schedule", available: true },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: true },
    ],
    rate: "$32.00",
  },
  {
    name: "Brian K.", role: "Journeyman HVAC", city: "St. Paul, MN",
    years: 14, rating: 4.9, shifts: 5, avatar: "/marketing/hs-3.png",
    specialties: ["Residential", "Installer", "Service Technician"],
    availability: [
      { label: "Same Day", icon: "schedule", available: false },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: false },
    ],
    rate: "$42.00",
  },
  {
    name: "Marcus D.", role: "Apprentice Plumber", city: "Bloomington, MN",
    years: 3, rating: 4.7, shifts: 11, avatar: "/marketing/hs-6.png",
    specialties: ["Residential", "Commercial", "Installer"],
    availability: [
      { label: "Same Day", icon: "schedule", available: true },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: false },
    ],
    rate: "$25.00",
  },
  {
    name: "David W.", role: "Framing Carpenter", city: "Madison, WI",
    years: 5, rating: 4.8, shifts: 9, avatar: "/marketing/hs-5.png",
    specialties: ["Residential", "New Construction", "Remodeling", "Cabinets", "Stairs & Railing"],
    availability: [
      { label: "Same Day", icon: "schedule", available: true },
      { label: "Short Term", icon: "calendar_month", available: true },
      { label: "Long Term", icon: "work", available: true },
    ],
    rate: "$30.00",
  },
];

// faqs imported from _data.ts

/* ─── Worker Card ───────────────────────────────────────────── */
function WorkerCardItem({ w }: { w: WorkerCard }) {
  return (
    <div className="worker-card">
      <div className="worker-card-header">
        <div className="worker-avatar-container">
          <img src={w.avatar} alt={w.name} className="worker-avatar" />
        </div>
        <div className="worker-identity">
          <div className="worker-name-row">
            <h3 className="worker-name">{w.name}</h3>
            <span className="verified-icon-inline" title="Verified Worker">
              <span className="material-symbols-outlined">check_circle</span>
            </span>
          </div>
          <div className="worker-role">{w.role}</div>
          <div className="worker-city">{w.city}</div>
        </div>
      </div>

      <div className="worker-stats-inline">
        <span className="stat-inline-item">{w.years} yrs</span>
        <span className="stat-separator">•</span>
        <span className="stat-inline-item rating-item">
          <span className="rating-val">{w.rating}</span>
          <span className="material-symbols-outlined star-icon">star</span>
        </span>
        <span className="stat-separator">•</span>
        <span className="stat-inline-item">{w.shifts} shifts</span>
      </div>

      <div className="specialties-tags">
        {w.specialties.map((s) => (
          <span key={s} className="specialty-badge">{s}</span>
        ))}
      </div>

      <div className="worker-availability">
        <div className="availability-title">Availability</div>
        <div className="availability-row">
          {w.availability.map((a) => (
            <div key={a.label} className={`avail-pill ${a.available ? "yes" : "no"}`}>
              <span className="material-symbols-outlined icon">{a.icon}</span>
              <span>{a.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card-divider" />

      <div className="worker-card-footer">
        <div className="worker-rate-info">
          <span className="rate-value">{w.rate}</span>
          <span className="rate-label">/hr</span>
        </div>
        <a href="/coming-soon" className="btn btn-primary book-worker-btn">Book Now</a>
      </div>
    </div>
  );
}

/* ─── FAQ Item ──────────────────────────────────────────────── */
export function FaqAccordionItem({ item }: { item: FaqItem }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`faq-item${open ? " active" : ""}`}>
      <button className="faq-question" onClick={() => setOpen(!open)}>
        <span>{item.q}</span>
        <span className="material-symbols-outlined icon">expand_more</span>
      </button>
      <div className="faq-answer">
        <p>{item.a}</p>
      </div>
    </div>
  );
}

/* ─── Capabilities Tabs ─────────────────────────────────────── */
export function CapabilitiesSection() {
  const [activeTab, setActiveTab] = useState<CapTab>("titles");

  return (
    <section className="electrical-capabilities-section">
      <div className="container">
        <div className="section-header" style={{ textAlign: "left", maxWidth: "100%", marginLeft: 0, marginRight: 0 }}>
          <h2 style={{ textAlign: "left", fontFamily: "'Oswald', sans-serif", fontSize: "2.5rem", color: "var(--secondary-color)", marginBottom: "1.5rem" }}>
            Electrical Roles, Skills, and Certifications Available in Minneapolis
          </h2>
          <p className="lead-text" style={{ textAlign: "left", fontSize: "1.125rem", lineHeight: "1.6", color: "var(--text-light)", maxWidth: "100%" }}>
            SmartBench covers the full spectrum of electrical roles in the Minneapolis market.
            We track 5 job titles, 13 specialties, and 17 different certifications for the electrical industry
            so you can find the right electrician, with the right skills fast.
          </p>
        </div>

        <div className="capabilities-grid">
          {/* Left: Tab buttons */}
          <div className="capabilities-left">
            {(["titles", "specialties", "certs"] as CapTab[]).map((tab) => {
              const label = tab === "titles" ? "Job Titles" : tab === "specialties" ? "Specialties" : "Certifications";
              const icon = tab === "titles" ? "badge" : tab === "specialties" ? "construction" : "verified";
              return (
                <button
                  key={tab}
                  className={`capabilities-vertical-card${activeTab === tab ? " active" : ""}`}
                  aria-selected={activeTab === tab}
                  aria-controls={`panel-${tab}`}
                  onClick={() => setActiveTab(tab)}
                >
                  <div className="vertical-card-icon">
                    <span className="material-symbols-outlined">{icon}</span>
                  </div>
                  <span className="vertical-card-label">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Panels */}
          <div className="capabilities-right">
            {/* Panel 1: Job Titles */}
            <div className={`capabilities-tab-panel${activeTab === "titles" ? " active" : ""}`} id="panel-titles" role="tabpanel">
              <div className="job-titles-ladder">
                {[
                  { level: "Entry", title: "Electrician Helper", desc: "Assists journeymen with material handling, basic wiring prep, and site cleanup.", rate: "$22–$28/hr" },
                  { level: "Level 1", title: "Electrician Apprentice", desc: "State-registered apprentice with hands-on training. Residential & commercial work.", rate: "$28–$36/hr" },
                  { level: "Low-V", title: "Low Voltage Technician", desc: "Installs data, security, fire alarm, and AV systems. No high-voltage license required.", rate: "$30–$42/hr" },
                  { level: "Level 2", title: "Journeyman Electrician", desc: "State-licensed journeyman for full electrical installations—commercial, residential, industrial.", rate: "$36–$52/hr" },
                  { level: "Master", title: "Master Electrician", desc: "Fully licensed for permit pulls, inspections, and complex project leadership.", rate: "$50–$70/hr" },
                ].map((r) => (
                  <div key={r.title} className="job-title-rung">
                    <div className="rung-level">{r.level}</div>
                    <div className="rung-info">
                      <h4>{r.title}</h4>
                      <p>{r.desc}</p>
                    </div>
                    <div className="rung-rate">{r.rate}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Panel 2: Specialties */}
            <div className={`capabilities-tab-panel${activeTab === "specialties" ? " active" : ""}`} id="panel-specialties" role="tabpanel">
              <div className="specialties-panel-grid">
                {[
                  "Residential Wiring","Commercial Electrical","Industrial Systems",
                  "Panel Upgrades","Service & Repair","New Construction Rough-In",
                  "Remodels & Retrofits","Switchgear","Motor Controls",
                  "Solar PV Systems","EV Charging","Fire Alarm Systems",
                  "Security Systems","Access Systems","Controls","AV / Sound",
                ].map((s) => (
                  <div key={s} className="specialty-item-card">
                    <div className="specialty-item-dot" />
                    <span className="specialty-item-name">{s}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Panel 3: Certifications */}
            <div className={`capabilities-tab-panel${activeTab === "certs" ? " active" : ""}`} id="panel-certs" role="tabpanel">
              <div className="certifications-panel-grid">
                <div className="cert-category-column">
                  <h4 className="cert-category-title">Safety &amp; Licensure</h4>
                  <div className="cert-list">
                    {["OSHA 10 Safety","OSHA 30 Safety","NFPA 70E Arc Flash Safety","First Aid / CPR","Apprentice Registration (MN/WI)","Journeyman License (MN/WI)","Master Electrician License (MN/WI)"].map((c) => (
                      <div key={c} className="cert-item">
                        <span className="material-symbols-outlined cert-icon">check_circle</span>
                        <span className="cert-name">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="cert-category-column">
                  <h4 className="cert-category-title">Solar &amp; Industrial</h4>
                  <div className="cert-list">
                    {["NABCEP PV Associate","NABCEP PV Installation Pro","Industrial Electrician Certification","Electrical Maintenance Tech","Automation & Control Tech"].map((c) => (
                      <div key={c} className="cert-item">
                        <span className="material-symbols-outlined cert-icon">check_circle</span>
                        <span className="cert-name">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="cert-category-column">
                  <h4 className="cert-category-title">Systems &amp; Comms</h4>
                  <div className="cert-list">
                    {["BICSI Installer 1 or 2","NICET Fire Alarm Systems (I–IV)","State Fire Alarm Tech / Installer","ESA Certified Alarm Technician","AVIXA CTS (Certified AV Specialist)"].map((c) => (
                      <div key={c} className="cert-item">
                        <span className="material-symbols-outlined cert-icon">check_circle</span>
                        <span className="cert-name">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── Worker Marquee ────────────────────────────────────────── */
export function WorkerMarquee() {
  const doubled = [...workers, ...workers];
  return (
    <section className="worker-marquee-section">
      <div className="container" style={{ maxWidth: "100%", width: "100%", paddingLeft: "40px", paddingRight: "40px" }}>
        <div className="section-header center" style={{ maxWidth: "100%", textAlign: "center" }}>
          <h2>Meet Your Next Team Member</h2>
          <p className="lead-text">
            Browse a sample of the vetted electricians available through SmartBench in the Twin Cities area.
          </p>
        </div>
        <div className="worker-cards-track-wrapper">
          <div className="worker-cards-track">
            {doubled.map((w, i) => (
              <WorkerCardItem key={`${w.name}-${i}`} w={w} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
