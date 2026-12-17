"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { products as demoProducts, formatINR, type Product } from "../../lib/products";
import { getProducts } from "../../lib/store-api";

export default function ShopPage() {
  const [products, setProducts] = useState<Product[]>(demoProducts);
  const [catalogSource, setCatalogSource] = useState<"demo" | "api">("demo");
  const [catalogError, setCatalogError] = useState("");

  useEffect(() => {
    getProducts().then((catalog) => {
      setProducts(catalog);
      setCatalogSource("api");
      setCatalogError("");
    }).catch((error: unknown) => {
      setCatalogError(error instanceof Error ? error.message : "The catalog API is unavailable.");
    });
  }, []);

  return (
    <main>
      <section className="page-hero">
        <p className="eyebrow">SHOP DOG CARE</p>
        <h1>Daily dental care.</h1>
        <p>Compare synthetic demo formats. These concepts are not approved or available for sale.</p>
      </section>
      <section className="shop-toolbar">
        <strong>{products.length} concepts</strong>
        <span className="status-pill">{catalogSource === "api" ? "Catalog API" : "Demo catalog"}</span>
      </section>
      {catalogError && <p className="catalog-error" role="status">Showing the sample catalog because the API could not be reached: {catalogError}</p>}
      <section className="shop-grid">
        {products.map((product) => (
          <Link className="shop-card" href={`/products/${product.slug}`} key={product.slug}>
            <div className="product-art tall" style={{ background: product.accent }}>
              {product.image ? <img className="product-custom-image" src={product.image} alt={product.name} loading="lazy" /> : product.type === "DENTAL_CHEW" ? <div className="pack chew-pack"><span>DAILY</span><b>DENTAL<br />CHEW</b><i /></div> : <div className="pack bottle"><span>DAILY</span><b>WATER<br />CARE</b><i /></div>}
            </div>
            <p className="card-type">{product.type === "DENTAL_CHEW" ? "Chew format" : "Water format"}</p>
            <h2>{product.name}</h2>
            <p>{product.pack}</p>
            <div className="card-bottom"><strong>{formatINR(product.price)}</strong><span>View product →</span></div>
          </Link>
        ))}
      </section>
    </main>
  );
}
