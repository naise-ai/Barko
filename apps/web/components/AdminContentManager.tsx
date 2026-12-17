"use client";

import { useState } from "react";

export type AdminContentEntry = {
  id: string;
  page: string;
  pageHeading: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  imageUrl: string;
  status: "draft" | "published";
  updatedAt: string;
};

const pages = [
  ["home", "Home"],
  ["about", "About"],
  ["services", "Services & products"],
  ["blog", "Blog & insights"],
  ["careers", "Careers"],
  ["partners", "Clients & partners"],
  ["testimonials", "Testimonials"],
  ["faqs", "FAQs"],
  ["contact", "Contact"],
  ["privacy", "Privacy policy"],
  ["terms", "Terms of service"]
];

const blankEntry = (): Omit<AdminContentEntry, "id" | "updatedAt"> => ({
  page: "about",
  pageHeading: "",
  slug: "",
  title: "",
  summary: "",
  body: "",
  imageUrl: "",
  status: "draft"
});

export default function AdminContentManager({ initialEntries }: { initialEntries: AdminContentEntry[] }) {
  const [entries, setEntries] = useState(initialEntries);
  const [form, setForm] = useState(blankEntry);
  const [editingId, setEditingId] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  function edit(entry: AdminContentEntry) {
    setEditingId(entry.id);
    setForm({
      page: entry.page,
      pageHeading: entry.pageHeading || "",
      slug: entry.slug,
      title: entry.title,
      summary: entry.summary,
      body: entry.body,
      imageUrl: entry.imageUrl || "",
      status: entry.status
    });
    setError("");
    setNotice("");
  }

  function clearForm() {
    setEditingId("");
    setForm(blankEntry());
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/cms/content${editingId ? `?id=${encodeURIComponent(editingId)}` : ""}`, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const result = await response.json();
      if (!response.ok || !result.data) throw new Error(result.error?.message || "Content could not be saved.");
      const saved = result.data as AdminContentEntry;
      setEntries((current) => editingId
        ? current.map((entry) => entry.id === editingId ? saved : entry)
        : [saved, ...current]);
      setNotice(editingId ? "Content updated." : "Content added.");
      clearForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Content could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function remove(entry: AdminContentEntry) {
    if (!window.confirm(`Delete "${entry.title}"? This cannot be undone.`)) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/cms/content?id=${encodeURIComponent(entry.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Content could not be deleted.");
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      if (editingId === entry.id) clearForm();
      setNotice("Content deleted.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Content could not be deleted.");
    } finally {
      setPending(false);
    }
  }

  const visibleEntries = filter === "all" ? entries : entries.filter((entry) => entry.page === filter);

  return (
    <div className="cms-manager">
      <div className="cms-manager-list">
        <div className="cms-manager-toolbar">
          <label>Filter by page
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">All pages</option>
              {pages.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <span>{visibleEntries.length} content item(s)</span>
        </div>
        {visibleEntries.length === 0 ? <p className="admin-empty">No content items for this page.</p> : visibleEntries.map((entry) => (
          <article className="cms-manager-entry" key={entry.id}>
            <div>
              <div className="cms-manager-labels">
                <span>{pages.find(([id]) => id === entry.page)?.[1] || entry.page}</span>
                <em className={entry.status}>{entry.status}</em>
              </div>
              <h3>{entry.title}</h3>
              <p>{entry.summary}</p>
            </div>
            <div className="cms-manager-actions">
              <button type="button" disabled={pending} onClick={() => edit(entry)}>Edit</button>
              <button className="danger" type="button" disabled={pending} onClick={() => remove(entry)}>Delete</button>
            </div>
          </article>
        ))}
      </div>

      <section className="cms-editor">
        <div className="admin-panel-heading">
          <div><p>Website CMS</p><h2>{editingId ? "Edit content" : "Add content"}</h2></div>
          {editingId && <button type="button" onClick={clearForm}>Cancel edit</button>}
        </div>
        {notice && <p className="cms-manager-success" role="status">{notice}</p>}
        {error && <p className="cms-manager-error" role="alert">{error}</p>}
        <form onSubmit={save}>
          <label>Website page
            <select required value={form.page} onChange={(event) => setForm({ ...form, page: event.target.value })}>
              {pages.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <label>Page heading (optional)<input maxLength={120} value={form.pageHeading} onChange={(event) => setForm({ ...form, pageHeading: event.target.value })} /></label>
          <label>Heading<input required minLength={3} maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>URL slug<input placeholder="Generated from heading if blank" maxLength={120} value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value })} /></label>
          <label>Short description<textarea required minLength={1} maxLength={300} rows={2} value={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.value })} /></label>
          <label>Page content<textarea required minLength={1} maxLength={5000} rows={6} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} /></label>
          <label>Image or video URL<input maxLength={500} placeholder="Optional site path or HTTPS URL" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} /></label>
          <label>Publishing status
            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as "draft" | "published" })}>
              <option value="draft">Draft (not public)</option>
              <option value="published">Published</option>
            </select>
          </label>
          <button className="admin-primary cms-save-button" disabled={pending} type="submit">{pending ? "Saving…" : editingId ? "Save changes" : "Add content"}</button>
        </form>
      </section>
    </div>
  );
}
