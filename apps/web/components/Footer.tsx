import Link from "next/link";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-main">
        <div>
          <Link className="brand brand-light" href="/"><span className="brand-mark">B</span><span>Barko</span></Link>
          <p>Thoughtful daily care for dogs.</p>
        </div>
        <div className="footer-links">
          <div><strong>Company</strong><Link href="/about">About us</Link><Link href="/partners">Clients & partners</Link><Link href="/careers">Careers</Link></div>
          <div><strong>Explore</strong><Link href="/services">Services & products</Link><Link href="/shop">Shop</Link><Link href="/guide">Dental guide</Link></div>
          <div><strong>Community</strong><Link href="/blog">Blog & insights</Link><Link href="/testimonials">Testimonials</Link><Link href="/faqs">FAQs</Link></div>
          <div><strong>Help</strong><Link href="/contact">Contact us</Link><Link href="/shipping">Shipping</Link><Link href="/returns">Returns</Link></div>
          <div><strong>Legal</strong><Link href="/privacy">Privacy policy</Link><Link href="/terms">Terms of service</Link></div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© 2026 Barko. Concept experience.</span>
        <span>Dog dental care • India-first</span>
      </div>
    </footer>
  );
}
