import Link from "next/link";
import { formatINR } from "../../lib/products";

type CheckoutPageProps = {
  searchParams: Promise<{ orderId?: string; totalPaise?: string; error?: string }>;
};

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const { orderId, totalPaise, error } = await searchParams;
  if (orderId) {
    const total = Number(totalPaise);
    return (
      <main className="empty-page success">
        <span className="success-mark">✓</span>
        <p className="eyebrow">DEMO ORDER</p>
        <h1>Demo order recorded.</h1>
        <p>Reference: <strong>{orderId}</strong></p>
        <p>Status: DEMO_CREATED · Total: {formatINR(Number.isFinite(total) ? total / 100 : 0)}</p>
        <p>Payment is not configured; this order is not payable. No address details were requested or saved.</p>
        <Link className="button primary" href="/shop">Continue browsing</Link>
      </main>
    );
  }

  return (
    <main className="checkout-page">
      <section>
        <p className="eyebrow">DEMO CHECKOUT · NOT PAYABLE</p>
        <h1>Review demo order</h1>
        <p>This creates a demo order from your cart so it appears in the admin panel. It does not collect contact or delivery details, and no payment is taken.</p>
        {error && <p className="catalog-error" role="alert">{error}</p>}
        <form action="/checkout/demo" method="post">
          <button className="button primary" type="submit">Place demo order</button>
        </form>
      </section>
      <aside className="checkout-aside">
        <h2>Demo only</h2>
        <p>Orders created here are recorded as `DEMO_CREATED` and are not payable.</p>
        <div className="demo-box"><b>Not live</b><span>No payment, inventory, carrier, or customer data is connected.</span></div>
      </aside>
    </main>
  );
}
