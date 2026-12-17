import ContactForm from "../../components/ContactForm";
import SiteContentList from "../../components/SiteContentList";

export const dynamic = "force-dynamic";

export default function SupportPage() {
  return (
    <main className="support-page">
      <SiteContentList page="contact" title="How can we help?" eyebrow="BARKO SUPPORT" />
      <ContactForm />
    </main>
  );
}
