import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { EmailForm } from "../_components/EmailForm";
import "../styles/coming-soon.css";

export const metadata: Metadata = {
  title: "SmartBench Coming Soon | Launching in MN & WI",
  description: "Join our mailing list and get 10% off your first purchase. SmartBench is launching in Minnesota and Wisconsin soon.",
};

export default function Page() {
  return (
    <>
      <NavBar />

      {/* Hero Section */}
      <section className="hero">
          <div className="container hero-content">
              <h1>Coming Soon <br /><span>We’re Getting Ready To Launch</span></h1>
          </div>
      </section>

      {/* Details Section */}
      <section className="union-advantage">
          <div className="container">
              <div className="advantage-content center">
                  <h2>We will be launching in MN & WI soon.</h2>
                  <p className="lead-text" style={{color: 'var(--text-light)', marginBottom: '0.5rem'}}>Join our mailing list to
                      be notified and get a</p>
                  <h2 style={{color: 'var(--primary-color)', fontSize: '2.5rem', marginTop: '0'}}>10% discount on your first
                      purchase.</h2>
                  
                  <EmailForm />
              </div>
          </div>
      </section>

      <Footer />
    </>
  );
}
