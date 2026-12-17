"use client";

import { useState } from "react";

export default function CareerApplicationForm() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setPending(true);
    setMessage("");
    setError("");
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/v1/careers/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          position: form.get("position"),
          resumeUrl: form.get("resumeUrl"),
          message: form.get("message")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Your application could not be sent.");
      setMessage(result.data.message);
      formElement.reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your application could not be sent.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="cms-form-section">
      <p className="eyebrow">EXPRESS YOUR INTEREST</p>
      <h2>Tell us a little about yourself</h2>
      <p>There are no verified openings at this time. Submissions are stored for the Barko admin team to review.</p>
      {message && <p className="cms-form-success" role="status">{message}</p>}
      {error && <p className="cms-form-error" role="alert">{error}</p>}
      <form className="support-form" onSubmit={submit}>
        <div className="field-grid">
          <label>Your name<input name="name" required minLength={2} maxLength={80} /></label>
          <label>Email address<input name="email" type="email" required maxLength={254} /></label>
        </div>
        <label>Area of interest<input name="position" required minLength={2} maxLength={120} placeholder="e.g. Community, design, operations" /></label>
        <label>Portfolio or profile URL<input name="resumeUrl" type="url" maxLength={500} placeholder="https://..." /></label>
        <label>Short introduction<textarea name="message" rows={5} required minLength={10} maxLength={2000} /></label>
        <button className="button primary" disabled={pending} type="submit">{pending ? "Sending…" : "Send application"}</button>
      </form>
    </section>
  );
}
