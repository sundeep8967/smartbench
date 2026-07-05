import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";

export const metadata: Metadata = {
  title: "SmartBench Locations | Construction Labor Marketplace",
  description: "Find skilled construction workers and temp staffing in your local area. View active locations in Minnesota and Wisconsin, and upcoming states.",
  alternates: { canonical: "https://smartbench.com/locations/" },
  openGraph: {
    title: "SmartBench Locations",
    description: "Find skilled construction workers in your local area.",
    url: "https://smartbench.com/locations/",
    type: "website",
  },
};

const upcomingStates = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
  "Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
  "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan",
  "Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey",
  "New Mexico","New York","North Carolina","North Dakota","Ohio","Oklahoma","Oregon",
  "Pennsylvania","Rhode Island","South Carolina","South Dakota","Tennessee","Texas",
  "Utah","Vermont","Virginia","Washington","West Virginia","Wyoming",
];

export default function LocationsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://smartbench.com/" },
              { "@type": "ListItem", "position": 2, "name": "Locations", "item": "https://smartbench.com/locations/" }
            ]
          }),
        }}
      />
      <NavBar />

      <section className="hero">
        <div className="container">
          <div className="section-header center" style={{ color: "white", marginBottom: 0 }}>
            <h1 style={{ color: "white" }}>SmartBench Locations</h1>
            <p className="hero-paragraph" style={{ margin: "0 auto" }}>
              Select your state or city to access our peer-to-peer construction labor sharing marketplace and find skilled local pros on demand.
            </p>
          </div>
        </div>
      </section>

      <section className="page-section bg-white">
        <div className="container">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "32px", marginBottom: "60px" }}>
            {/* Minnesota */}
            <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: "1rem", padding: "32px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
              <a href="/construction-staffing/minnesota-state" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", textDecoration: "none", marginBottom: "20px" }}>
                <h2 style={{ margin: 0, fontSize: "1.75rem", color: "var(--secondary-color)" }}>Minnesota</h2>
                <span className="material-symbols-outlined" style={{ color: "var(--primary-color)" }}>arrow_forward</span>
              </a>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {["Minneapolis","St. Paul","Bloomington","Duluth","Rochester","St. Cloud","Mankato","Brainerd"].map((city) => (
                  <a key={city} href={`/construction-staffing/${city.toLowerCase().replace(/\.\s*/g,"").replace(/\s+/g,"-")}-mn`}
                    style={{ padding: "6px 14px", border: "1px solid #E5E7EB", borderRadius: "6px", fontSize: "0.9rem", color: "var(--secondary-color)", fontWeight: 500, transition: "all 0.2s" }}>
                    {city}
                  </a>
                ))}
              </div>
            </div>

            {/* Wisconsin */}
            <div style={{ background: "white", border: "1px solid #E5E7EB", borderRadius: "1rem", padding: "32px", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
              <a href="/construction-staffing/wisconsin-state" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", textDecoration: "none", marginBottom: "20px" }}>
                <h2 style={{ margin: 0, fontSize: "1.75rem", color: "var(--secondary-color)" }}>Wisconsin</h2>
                <span className="material-symbols-outlined" style={{ color: "var(--primary-color)" }}>arrow_forward</span>
              </a>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                {["Appleton","Green Bay","Hudson","Kenosha","La Crosse","Madison","Milwaukee","Wausau"].map((city) => (
                  <a key={city} href={`/construction-staffing/${city.toLowerCase().replace(/\s+/g,"-")}-wi`}
                    style={{ padding: "6px 14px", border: "1px solid #E5E7EB", borderRadius: "6px", fontSize: "0.9rem", color: "var(--secondary-color)", fontWeight: 500 }}>
                    {city}
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div style={{ borderTop: "1px solid #E5E7EB", paddingTop: "48px" }}>
            <h3 style={{ fontSize: "1.5rem", color: "var(--secondary-color)", marginBottom: "24px" }}>Other States</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: "12px" }}>
              {upcomingStates.map((state) => (
                <div key={state} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", border: "1px solid #E5E7EB", borderRadius: "8px", backgroundColor: "#F9FAFB" }}>
                  <span style={{ fontSize: "0.9rem", color: "var(--text-light)", fontWeight: 500 }}>{state}</span>
                  <span style={{ fontSize: "0.7rem", backgroundColor: "#F3F4F6", color: "var(--text-light)", padding: "2px 8px", borderRadius: "4px", border: "1px solid #E5E7EB" }}>Soon</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}
