"use client";

import { useState } from "react";

export type AdminSubmission = {
  id: string;
  type: "contact" | "application";
  name: string;
  email: string;
  subject: string;
  message: string;
  resumeUrl: string;
  createdAt: string;
};

function formatDate(value: string) {
  return value
    ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "Just now";
}

export default function SubmissionInbox({ initialSubmissions }: { initialSubmissions: AdminSubmission[] }) {
  const [submissions, setSubmissions] = useState(initialSubmissions);
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState("");

  async function remove(submission: AdminSubmission) {
    if (!window.confirm("Delete this personal-data submission? This cannot be undone.")) return;
    setPendingId(submission.id);
    setError("");
    try {
      const response = await fetch(`/api/v1/admin/submissions/${encodeURIComponent(submission.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Submission could not be deleted.");
      setSubmissions((current) => current.filter((item) => item.id !== submission.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Submission could not be deleted.");
    } finally {
      setPendingId("");
    }
  }

  return (
    <>
      {error && <p className="cms-manager-error" role="alert">{error}</p>}
      {submissions.length === 0 ? <div className="admin-empty-state"><span>0</span><h3>No submissions yet</h3><p>Website contact enquiries and career applications will appear here.</p></div> : (
        <div className="cms-submissions">
          {submissions.map((submission) => (
            <article key={submission.id}>
              <div><span className="cms-submission-type">{submission.type === "application" ? "Career application" : "Contact enquiry"}</span><time>{formatDate(submission.createdAt)}</time></div>
              <h3>{submission.subject}</h3>
              <p><strong>{submission.name}</strong> · <a href={`mailto:${encodeURIComponent(submission.email)}`}>{submission.email}</a></p>
              <p>{submission.message}</p>
              {submission.resumeUrl && <a href={submission.resumeUrl} target="_blank" rel="noreferrer">Open portfolio link</a>}
              <button className="cms-delete-submission" type="button" disabled={pendingId === submission.id} onClick={() => remove(submission)}>
                {pendingId === submission.id ? "Deleting…" : "Delete submission"}
              </button>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
