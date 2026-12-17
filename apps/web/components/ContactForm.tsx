"use client";

import { useState } from "react";

export default function ContactForm() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/v1/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          subject: form.get("subject"),
          message: form.get("message")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Your enquiry could not be sent.");
      setMessage(result.data.message);
      formElement.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your enquiry could not be sent.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="cms-form-section">
      <p className="eyebrow">CONTACT BARKO</p>
      <h2>Send us a message</h2>
      <p>For urgent or severe symptoms, contact a veterinarian promptly. Please do not include sensitive medical information.</p>
      {message && <p className="cms-form-success" role="status">{message}</p>}
      {error && <p className="cms-form-error" role="alert">{error}</p>}
      <form className="support-form" onSubmit={submit}>
        <div className="field-grid">
          <label>Your name<input name="name" required minLength={2} maxLength={80} /></label>
          <label>Email address<input name="email" type="email" required maxLength={254} /></label>
        </div>
        <label>Subject<input name="subject" required minLength={2} maxLength={120} /></label>
        <label>Message<textarea name="message" rows={5} required minLength={10} maxLength={2000} /></label>
        <button className="button primary" disabled={pending} type="submit">{pending ? "Sending…" : "Send message"}</button>
      </form>
    </section>
  );
}
