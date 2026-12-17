"use client";

import { useState } from "react";

export type AdminProduct = {
  id: string;
  slug: string;
  name: string;
  species: string;
  productType: string;
  status: string;
  shortDescription: string;
  pricePaise: number;
  currency: string;
  packSize: string;
  image: string;
  approved: boolean;
  disclaimer: string;
};

type ProductForm = Omit<AdminProduct, "pricePaise" | "currency"> & { price: string };

function blankProduct(): ProductForm {
  return {
    id: "",
    slug: "",
    name: "",
    species: "DOG",
    productType: "DENTAL_CHEW",
    status: "DRAFT",
    shortDescription: "",
    price: "0",
    packSize: "",
    image: "",
    approved: false,
    disclaimer: "SYNTHETIC DEMO — requires product and safety review"
  };
}

export default function AdminProductManager({ initialProducts }: { initialProducts: AdminProduct[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [form, setForm] = useState(blankProduct);
  const [editingId, setEditingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  function edit(product: AdminProduct) {
    setEditingId(product.id);
    setForm({
      id: product.id,
      slug: product.slug,
      name: product.name,
      species: product.species,
      productType: product.productType,
      status: product.status,
      shortDescription: product.shortDescription,
      price: (product.pricePaise / 100).toFixed(2),
      packSize: product.packSize,
      image: product.image,
      approved: product.approved,
      disclaimer: product.disclaimer
    });
    setError("");
    setNotice("");
  }

  function clearForm() {
    setEditingId("");
    setForm(blankProduct());
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    const pricePaise = Math.round(Number(form.price) * 100);
    if (!Number.isFinite(pricePaise)) {
      setError("Enter a valid product price.");
      setPending(false);
      return;
    }
    const { price, ...details } = form;
    try {
      const response = await fetch(editingId ? `/api/v1/admin/products/${encodeURIComponent(editingId)}` : "/api/v1/admin/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, pricePaise })
      });
      const result = await response.json();
      if (!response.ok || !result.data) throw new Error(result.error?.message || "Product could not be saved.");
      const saved = result.data as AdminProduct;
      setProducts((current) => editingId
        ? current.map((product) => product.id === editingId ? saved : product)
        : [saved, ...current]);
      setNotice(editingId ? "Product updated." : "Product added.");
      clearForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Product could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function remove(product: AdminProduct) {
    if (!window.confirm(`Delete "${product.name}" from the catalog?`)) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/admin/products/${encodeURIComponent(product.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Product could not be deleted.");
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (editingId === product.id) clearForm();
      setNotice("Product deleted.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Product could not be deleted.");
    } finally {
      setPending(false);
    }
  }

  function update<K extends keyof ProductForm>(key: K, value: ProductForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="product-manager">
      <div className="product-manager-list">
        {products.length === 0 ? <p className="admin-empty">No catalog products yet.</p> : products.map((product) => (
          <article className="product-manager-row" key={product.id}>
            <div className="admin-product"><i className={product.productType === "DENTAL_CHEW" ? "chew" : "additive"} /><div><b>{product.name}</b><small>{product.packSize} · {(product.pricePaise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })}</small></div></div>
            <span className="product-manager-status">{product.status === "PUBLISHED" ? "Published" : "Draft"}{product.approved ? " · Reviewed" : " · Review pending"}</span>
            <div className="cms-manager-actions">
              <button type="button" disabled={pending} onClick={() => edit(product)}>Edit</button>
              <button className="danger" type="button" disabled={pending} onClick={() => remove(product)}>Delete</button>
            </div>
          </article>
        ))}
      </div>

      <section className="cms-editor">
        <div className="admin-panel-heading">
          <div><p>Catalog management</p><h2>{editingId ? "Edit product" : "Add product"}</h2></div>
          {editingId && <button type="button" onClick={clearForm}>Cancel edit</button>}
        </div>
        {notice && <p className="cms-manager-success" role="status">{notice}</p>}
        {error && <p className="cms-manager-error" role="alert">{error}</p>}
        <form onSubmit={save}>
          <label>Product name<input required minLength={2} maxLength={100} value={form.name} onChange={(event) => update("name", event.target.value)} /></label>
          <label>URL slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={120} value={form.slug} onChange={(event) => update("slug", event.target.value)} /></label>
          <label>Description<textarea required maxLength={500} rows={3} value={form.shortDescription} onChange={(event) => update("shortDescription", event.target.value)} /></label>
          <div className="field-grid">
            <label>Type<select value={form.productType} onChange={(event) => update("productType", event.target.value)}>
              <option value="DENTAL_CHEW">Dental chew</option><option value="WATER_ADDITIVE">Water additive</option>
            </select></label>
            <label>Pack size<input required maxLength={50} value={form.packSize} onChange={(event) => update("packSize", event.target.value)} /></label>
          </div>
          <label>Price (INR)<input type="number" min="0" max="10000000" step="0.01" required value={form.price} onChange={(event) => update("price", event.target.value)} /></label>
          <label>Image URL<input maxLength={500} value={form.image} onChange={(event) => update("image", event.target.value)} placeholder="/products/item.svg or HTTPS URL" /></label>
          <label>Publishing status<select value={form.status} onChange={(event) => update("status", event.target.value)}>
            <option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option>
          </select></label>
          <label>Review status<select value={String(form.approved)} onChange={(event) => update("approved", event.target.value === "true")}>
            <option value="false">Review pending</option><option value="true">Reviewed</option>
          </select></label>
          <label>Product disclaimer<textarea required maxLength={300} rows={2} value={form.disclaimer} onChange={(event) => update("disclaimer", event.target.value)} /></label>
          <button className="admin-primary cms-save-button" disabled={pending} type="submit">{pending ? "Saving…" : editingId ? "Save product" : "Add product"}</button>
        </form>
      </section>
    </div>
  );
}
