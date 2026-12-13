import Link from "next/link";
import { cookies } from "next/headers";
import { products, formatINR } from "../../lib/products";
import { requestSessionApi } from "../../lib/server-api";
import type { Cart } from "../../lib/store-api";

type CartPageProps = {
  searchParams: Promise<{ added?: string; error?: string }>;
};

export default async function CartPage({ searchParams }: CartPageProps) {
  const { added, error: queryError } = await searchParams;
  const cookieStore = await cookies();
  const sessionId = cookieStore.get("barko-session-id")?.value;
  const authToken = cookieStore.get("barko-auth")?.value || "";
  let cart: Cart | null = null;
  let error = queryError || "";

  if (sessionId) {
    try {
      cart = await requestSessionApi<Cart>(sessionId, "/api/v1/cart", {}, authToken);
    } catch (requestError) {
      error = requestError instanceof Error ? requestError.message : "Could not load your cart.";
    }
  }

  if (!cart || !cart.lines.length) return (
    <main className="empty-page">
      <p className="eyebrow">YOUR CART</p>
      <h1>{error ? "We could not load your cart." : "Your cart is ready for a fresh start."}</h1>
      {added === "1" && <p>Item added to your cart.</p>}
      {error && <p className="catalog-error" role="alert">{error}</p>}
      <Link className="button primary" href="/shop">Explore products</Link>
    </main>
  );

  return (
    <main className="cart-page">
      <h1>Your cart</h1>
      {added === "1" && <p className="cart-confirm" role="status">Item added to your cart.</p>}
      {error && <p className="catalog-error" role="alert">{error}</p>}
      <div className="cart-layout">
        <div className="cart-lines">
          {cart.lines.map((line) => {
            const product = products.find((item) => item.id === line.productId);
            return (
              <div className="cart-line" key={line.lineId}>
                <div className="cart-thumb" style={{ background: product?.accent || "#dce8df" }}><span>{product?.type === "DENTAL_CHEW" ? "CHEW" : "WATER"}</span></div>
                <div className="cart-line-info">
                  <p>{product?.pack || "Demo item"}</p><h2>{line.name}</h2>
                  <form action="/cart/remove" method="post">
                    <input type="hidden" name="lineId" value={line.lineId} />
                    <button type="submit">Remove</button>
                  </form>
                </div>
                <form className="cart-quantity-form" action="/cart/update" method="post">
                  <input type="hidden" name="lineId" value={line.lineId} />
                  <label>Qty<input type="number" name="quantity" min="1" max="10" defaultValue={line.quantity} /></label>
                  <button type="submit">Update</button>
                </form>
                <strong>{formatINR(line.pricePaise / 100 * line.quantity)}</strong>
              </div>
            );
          })}
        </div>
        <aside className="order-summary">
          <h2>Order summary</h2>
          <div><span>Subtotal</span><strong>{formatINR(cart.subtotalPaise / 100)}</strong></div>
          <div><span>Demo shipping</span><strong>{cart.shippingPaise === 0 ? "Free" : formatINR(cart.shippingPaise / 100)}</strong></div>
          <div className="summary-total"><span>Estimated total</span><strong>{formatINR(cart.totalPaise / 100)}</strong></div>
          <Link className="button primary" href="/checkout">Continue to checkout</Link>
          <p>Demo checkout only — no real payment will be taken.</p>
        </aside>
      </div>
    </main>
  );
}
