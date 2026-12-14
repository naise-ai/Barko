export function normalizeApiOrigin(value: string) {
  const url = new URL(value);
  const pathname = url.pathname
    .replace(/\/+$/, "")
    .replace(/\/api(?:\/v1)?$/i, "");
  return `${url.origin}${pathname}`;
}

export function getApiOrigin() {
  const origin = process.env.BARKO_API_URL || process.env.API_BASE_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:4000");
  if (!origin) throw new Error("The API service is not configured for this deployment.");
  return normalizeApiOrigin(origin);
}
