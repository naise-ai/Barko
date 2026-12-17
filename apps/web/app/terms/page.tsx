import SiteContentList from "../../components/SiteContentList";

export const dynamic = "force-dynamic";

export default function Page() {
  return <SiteContentList page="terms" title="Terms of service" eyebrow="LEGAL" />;
}
