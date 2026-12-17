"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { products as demoProducts, formatINR, type Product } from "../../../lib/products";
import { getProduct } from "../../../lib/store-api";

export default function ProductPage() {
  const params = useParams();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const demoProduct = demoProducts.find((item) => item.slug === slug);
  const [product, setProduct] = useState<Product | undefined>(demoProduct);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getProduct(slug).then((result) => {
      if (active) {
        setProduct(result);
        setError("");
      }
    }).catch((requestError: unknown) => {
      if (active) {
        setProduct(demoProduct);
        setError(requestError instanceof Error ? requestError.message : "The product API is unavailable.");
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [slug, demoProduct]);

  if (!product) return <main className="empty-page"><h1>{loading ? "Loading product…" : "Product unavailable"}</h1>{error && <p role="alert">{error}</p>}<Link href="/shop">Return to shop</Link></main>;

  return (
    <main className="pdp">
      <div className="pdp-gallery">
        <div className="pdp-art" style={{ background: product.accent }}>
          {product.image ? <img className="product-custom-image" src={product.image} alt={product.name} /> : product.type === "DENTAL_CHEW" ? <div className="pack chew-pack large"><span>DAILY</span><b>DENTAL<br />CHEW</b><i /></div> : <div className="pack bottle large"><span>DAILY</span><b>WATER<br />CARE</b><i /></div>}
        </div>
      </div>
      <div className="pdp-info">
        <p className="eyebrow">FOR DOGS · {product.pack}</p>
        <h1>{product.name}</h1>
        <p className="pdp-description">{product.description}</p>
        <strong className="pdp-price">{formatINR(product.price)}</strong>
        <p className="tax-note">Demo pricing · Taxes and delivery to be confirmed</p>
        {error && <p className="catalog-error" role="alert">{error} Showing the sample product data.</p>}
        <div className="product-warning"><b>Before purchase</b><span>Check the approved size or dose, and speak to a veterinarian if your dog has symptoms or a history of oral problems.</span></div>
        <form className="purchase-row" action="/cart/add" method="post">
          <label className="quantity-label">Quantity<input className="quantity-input" type="number" name="quantity" min="1" max="10" defaultValue="1" /></label>
          <input type="hidden" name="productId" value={product.id} />
          <button className="button primary add-button" type="submit">Add to cart</button>
        </form>
        <Link className="checkout-link" href="/cart">View cart →</Link>
        <div className="pdp-disclaimer">{product.note}</div>
      </div>
      <section className="pdp-details">
        <div><h2>What to know</h2><p>This is a design and engineering demonstration. Ingredient, nutritional, weight-band, dose, warning and claim data have intentionally not been invented.</p></div>
        <div><h2>How it fits</h2><p>{product.type === "DENTAL_CHEW" ? "A chew format requires an approved size, supervision and texture assessment." : "A water additive requires an approved concentration, volume basis and refill rule."}</p></div>
        <div><h2>Need help?</h2><p>Persistent bad breath, oral pain, bleeding, swelling or refusal to eat should be discussed with a veterinarian.</p></div>
      </section>
    </main>
  );
}
