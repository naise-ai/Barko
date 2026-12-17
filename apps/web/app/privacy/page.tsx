import SiteContentList from "../../components/SiteContentList";

export const dynamic = "force-dynamic";

export default function Page() {
  return <SiteContentList page="privacy" title="Privacy policy" eyebrow="LEGAL" />;
}
