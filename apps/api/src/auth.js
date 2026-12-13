import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const developmentSecret = "barko-local-auth-secret-change-before-deploy";
const tokenLifetimeSeconds = 60 * 60 * 12;

function authSecret() {
  const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : developmentSecret);
  if (secret.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters.");
  return secret;
}

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = await scrypt(password, salt, 64);
  return { salt, hash: hash.toString("hex") };
}

export async function verifyPassword(password, salt, expectedHash) {
  const actual = await scrypt(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function createAuthToken(user) {
  const payload = Buffer.from(JSON.stringify({
    sub: user.userId,
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + tokenLifetimeSeconds
  })).toString("base64url");
  const signature = createHmac("sha256", authSecret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyAuthToken(token) {
  try {
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return null;
    const expected = createHmac("sha256", authSecret()).update(payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof claims.sub !== "string" || typeof claims.email !== "string" ||
        !["customer", "admin"].includes(claims.role) || claims.exp <= Date.now() / 1000) return null;
    return claims;
  } catch {
    return null;
  }
}

export function secureStringEqual(left, right) {
  const leftDigest = createHmac("sha256", authSecret()).update(left).digest();
  const rightDigest = createHmac("sha256", authSecret()).update(right).digest();
  return timingSafeEqual(leftDigest, rightDigest);
}

export function hashPasswordResetOtp(email, otp) {
  return createHmac("sha256", authSecret()).update(`${email}:${otp}`).digest("hex");
}
