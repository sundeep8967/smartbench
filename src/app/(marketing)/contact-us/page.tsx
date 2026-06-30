import { Metadata } from "next";
import { NavBar } from "../_components/NavBar";
import { Footer } from "../_components/Footer";
import { ContactForm } from "../_components/ContactForm";
import "../styles/contact-us.css";

export const metadata: Metadata = {
  title: "Contact SmartBench",
  description: "Get in touch with the SmartBench team. We're here to help you optimize your construction workforce.",
};

export default function Page() {
  return (
    <>
      <NavBar activePage="contact-us" />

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
                  <ContactForm />
              </div>
          </div>
      </section>

      <Footer />
    </>
  );
}
