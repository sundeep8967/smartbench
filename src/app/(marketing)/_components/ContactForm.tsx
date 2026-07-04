"use client";

import { useState } from "react";

export function ContactForm() {
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus("submitting");

    const form = e.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        setStatus("success");
        form.reset();
      } else {
        setStatus("error");
      }
    } catch (error) {
      setStatus("error");
    }
  };

  return (
    <div className="contact-form-wrapper">
      <h2 style={{ marginBottom: "24px", fontSize: "1.75rem" }}>Send us a message</h2>
      <form onSubmit={handleSubmit} id="contact-form">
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
          <textarea id="message" name="message" rows={5} placeholder="Type your message here..." required></textarea>
        </div>
        <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={status === "submitting"}>
          {status === "submitting" ? "Sending..." : "Send Message"}
        </button>
      </form>
      {status === "success" && (
        <div id="contact-success" className="form-success" style={{ display: "block", marginTop: "16px", color: "green" }}>
          Thank you! Your message has been sent successfully. We'll get back to you soon.
        </div>
      )}
      {status === "error" && (
        <div className="form-error" style={{ color: "red", marginTop: "16px" }}>
          There was an error sending your message. Please try again.
        </div>
      )}
    </div>
  );
}
