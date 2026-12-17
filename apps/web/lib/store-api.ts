import type { Product } from "./products";

type ApiProduct = {
  id: string;
  slug: string;
  name: string;
  productType: Product["type"];
  shortDescription: string;
  pricePaise: number;
  packSize: string;
  image?: string;
  approved: boolean;
  disclaimer: string;
};

type ApiEnvelope<T> = {
  data?: T;
  error?: { message?: string };
};

export type CartLine = {
  lineId: string;
  productId: string;
  name: string;
  quantity: number;
  pricePaise: number;
  status: string;
};

export type Cart = {
  id: string;
  lines: CartLine[];
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
};

export type DemoOrder = {
  orderId: string;
  status: "DEMO_CREATED";
  totalPaise: number;
  nextAction: string;
};

export type SiteContentEntry = {
  id: string;
  page: string;
  pageHeading: string;
  slug: string;
  title: string;
  summary: string;
  body: string;
  imageUrl: string;
  status: "draft" | "published";
};

function sessionId() {
  const key = "barko-session-id";
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(`${key}=`));
  let value = cookie ? decodeURIComponent(cookie.slice(key.length + 1)) : localStorage.getItem(key);
  if (!value) {
    value = window.crypto.randomUUID();
  }
  localStorage.setItem(key, value);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${key}=${encodeURIComponent(value)}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
  return value;
}

async function request<T>(path: string, init: RequestInit = {}, withSession = false): Promise<T> {
  const headers = new Headers(init.headers);
  if (withSession) headers.set("X-Session-Id", sessionId());
  if (init.body) headers.set("Content-Type", "application/json");

  const response = await fetch(path, { ...init, headers });
  const result = await response.json() as ApiEnvelope<T>;
  if (!response.ok || result.data === undefined) {
    throw new Error(result.error?.message || `API request failed (${response.status}).`);
  }
  return result.data;
}

function toProduct(product: ApiProduct): Product {
  const isChew = product.productType === "DENTAL_CHEW";
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    type: product.productType,
    pack: product.packSize,
    price: product.pricePaise / 100,
    description: product.shortDescription,
    note: product.disclaimer,
    accent: isChew ? "#f4a57d" : "#83bcb1",
    image: product.image
  };
}

export async function getProducts(): Promise<Product[]> {
  const products = await request<ApiProduct[]>("/api/v1/products");
  return products.map(toProduct);
}

export async function getProduct(slug: string): Promise<Product> {
  const product = await request<ApiProduct>(`/api/v1/products/${encodeURIComponent(slug)}`);
  return toProduct(product);
}

export function getSiteContent(page: string): Promise<SiteContentEntry[]> {
  return request<SiteContentEntry[]>(`/api/v1/content?page=${encodeURIComponent(page)}`);
}

export function getCart(): Promise<Cart> {
  return request<Cart>("/api/v1/cart", {}, true);
}

export function addCartItem(productId: string, quantity: number): Promise<Cart> {
  return request<Cart>("/api/v1/cart", {
    method: "POST",
    body: JSON.stringify({ productId, quantity })
  }, true);
}

export function updateCartItem(lineId: string, quantity: number): Promise<Cart> {
  return request<Cart>(`/api/v1/cart/items/${encodeURIComponent(lineId)}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity })
  }, true);
}

export function removeCartItem(lineId: string): Promise<Cart> {
  return request<Cart>(`/api/v1/cart/items/${encodeURIComponent(lineId)}`, {
    method: "DELETE"
  }, true);
}

export function createDemoOrder(): Promise<DemoOrder> {
  return request<DemoOrder>("/api/v1/checkout/orders", {
    method: "POST"
  }, true);
}

export function notifyCartUpdated() {
  window.dispatchEvent(new Event("barko-cart-updated"));
}
