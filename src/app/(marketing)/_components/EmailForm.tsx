"use client";

import { useState } from "react";

export function EmailForm() {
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
    <div className="email-form-wrapper" style={{ marginTop: "40px" }}>
      <form onSubmit={handleSubmit} id="coming-soon-form" className="email-form">
        <input type="hidden" name="access_key" value="654f5e52-274b-402e-b326-dedcb10f2a5f" />
        <input type="hidden" name="from_name" value="SmartBench Coming Soon" />
        <input type="hidden" name="subject" value="New Subscriber from Coming Soon Page" />
        <input type="email" name="email" placeholder="Enter your email address" className="large-email-field" required />
        <button type="submit" className="btn btn-primary btn-large" disabled={status === "submitting"}>
          {status === "submitting" ? "Sending..." : "Send"}
        </button>
      </form>
      {status === "success" && (
        <div id="coming-soon-success" className="form-success" style={{ display: "block", marginTop: "16px", color: "green" }}>
          Thank you! You have been added to our mailing list.
        </div>
      )}
      {status === "error" && (
        <div className="form-error" style={{ color: "red", marginTop: "16px" }}>
          There was an error subscribing. Please try again.
        </div>
      )}
    </div>
  );
}
