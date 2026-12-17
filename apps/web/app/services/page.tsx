import Link from "next/link";
import SiteContentList from "../../components/SiteContentList";

export const dynamic = "force-dynamic";

export default function ServicesPage() {
  return (
    <>
      <SiteContentList page="services" title="Services & products" eyebrow="WHAT WE DO" />
      <section className="cms-page-cta">
        <p>Explore our current concept catalog. Items and prices are synthetic demonstrations, not products for sale.</p>
        <Link className="button primary" href="/shop">Explore the catalog</Link>
      </section>
    </>
  );
}
