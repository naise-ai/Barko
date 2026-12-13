import { createHmac, timingSafeEqual } from "node:crypto";

export type AuthClaims = {
  sub: string;
  email: string;
  name: string;
  role: "customer" | "admin";
  exp: number;
};

const developmentSecret = "barko-local-auth-secret-change-before-deploy";

function authSecret() {
  const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : developmentSecret);
  if (secret.length < 32) return "";
  return secret;
}

export function verifyAuthToken(token: string | undefined): AuthClaims | null {
  try {
    if (!token) return null;
    const secret = authSecret();
    if (!secret) return null;
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return null;
    const expected = createHmac("sha256", secret).update(payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AuthClaims;
    if (typeof claims.sub !== "string" || typeof claims.email !== "string" ||
        typeof claims.name !== "string" || !["customer", "admin"].includes(claims.role) ||
        !Number.isFinite(claims.exp) || claims.exp <= Date.now() / 1000) return null;
    return claims;
  } catch {
    return null;
  }
}
