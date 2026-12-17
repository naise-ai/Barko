import { getApiOrigin } from "../lib/api-origin";

type SiteContentEntry = {
  id: string;
  pageHeading: string;
  title: string;
  summary: string;
  body: string;
  imageUrl: string;
  status: string;
};

export default async function SiteContentList({
  page,
  title,
  eyebrow,
  faq = false
}: {
  page: string;
  title: string;
  eyebrow: string;
  faq?: boolean;
}) {
  let entries: SiteContentEntry[] = [];
  let error = "";
  try {
    const response = await fetch(`${getApiOrigin()}/api/v1/content?page=${encodeURIComponent(page)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok || !Array.isArray(result.data)) throw new Error(result.error?.message || "Content could not be loaded.");
    entries = result.data;
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "The content service is unavailable.";
  }

  return (
    <section className="cms-page">
      <section className="page-hero">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{entries.find((entry) => entry.pageHeading)?.pageHeading || title}</h1>
      </section>
      {error && <p className="cms-public-error" role="status">Some page content could not be loaded: {error}</p>}
      <section className={faq ? "cms-entry-list cms-faq-list" : "cms-entry-list"}>
        {entries.map((entry, index) => faq ? (
          <details className="cms-faq" key={entry.id}>
            <summary>{entry.title}</summary>
            <p className="cms-entry-summary">{entry.summary}</p>
            <p>{entry.body}</p>
          </details>
        ) : (
          <article className="cms-entry" key={entry.id}>
            {entry.imageUrl && (/\.(mp4|webm|ogg)(\?.*)?$/i.test(entry.imageUrl)
              ? <video controls preload="metadata" aria-label={entry.title}><source src={entry.imageUrl} /></video>
              : <img src={entry.imageUrl} alt={entry.title} loading="lazy" />)}
            <div>
              <span className="cms-entry-number" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <h2>{entry.title}</h2>
              <p className="cms-entry-summary">{entry.summary}</p>
              <p>{entry.body}</p>
            </div>
          </article>
        ))}
        {!error && entries.length === 0 && <p className="cms-empty">There is no published content here yet.</p>}
      </section>
    </section>
  );
}
