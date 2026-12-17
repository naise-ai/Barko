import CareerApplicationForm from "../../components/CareerApplicationForm";
import SiteContentList from "../../components/SiteContentList";

export const dynamic = "force-dynamic";

export default function CareersPage() {
  return (
    <>
      <SiteContentList page="careers" title="Careers at Barko" eyebrow="GROW WITH US" />
      <CareerApplicationForm />
    </>
  );
}
