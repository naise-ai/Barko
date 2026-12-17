import { existsSync } from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { createAuthToken, hashPassword, hashPasswordResetOtp, secureStringEqual, verifyAuthToken, verifyPassword } from "./auth.js";
import { isPasswordResetEmailConfigured, sendPasswordResetEmail } from "./email.js";
import { Activity, Cart, Order, PasswordReset, Product, SiteContent, SiteSubmission, User } from "./models.js";
import { contentPages, defaultSiteContent } from "./site-content.js";

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env");
if (existsSync(envPath)) dotenv.config({ path: envPath });

const app = express();
app.locals.sendPasswordResetEmail = sendPasswordResetEmail;
const defaultWebOrigin = "http://localhost:3000";
const allowedOrigins = (process.env.WEB_ORIGIN || (process.env.NODE_ENV === "production" ? "" : defaultWebOrigin))
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  allowedHeaders: ["Content-Type", "X-Session-Id", "X-Request-Id"],
  exposedHeaders: ["X-Request-Id", "X-Session-Id"]
}));
app.use(express.json({ limit: "1mb" }));
app.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

export const products = [
  {
    id: "demo-chew",
    slug: "daily-dental-chew",
    name: "Daily Dental Chew",
    species: "DOG",
    productType: "DENTAL_CHEW",
    status: "PUBLISHED",
    shortDescription: "A daily chew concept for a manageable at-home oral-care routine.",
    pricePaise: 49900,
    currency: "INR",
    packSize: "10 pieces",
    image: "",
    approved: false,
    disclaimer: "SYNTHETIC DEMO — unapproved product concept"
  },
  {
    id: "demo-additive",
    slug: "daily-water-additive",
    name: "Daily Water Additive",
    species: "DOG",
    productType: "WATER_ADDITIVE",
    status: "PUBLISHED",
    shortDescription: "A water-based concept designed for a simple daily routine.",
    pricePaise: 69900,
    currency: "INR",
    packSize: "250 mL",
    image: "",
    approved: false,
    disclaimer: "SYNTHETIC DEMO — unapproved product concept"
  }
];

const memoryCarts = new Map();
const memoryOrders = [];
const memoryUsers = new Map();
const memoryPasswordResets = new Map();
const memoryActivities = [];
const memorySiteContent = defaultSiteContent.map((item) => ({
  ...item,
  createdAt: new Date(),
  updatedAt: new Date()
}));
const memorySiteSubmissions = [];
const PASSWORD_RESET_TTL_MS = 60 * 1000;
const PASSWORD_RESET_MAX_ATTEMPTS = 5;
const PASSWORD_RESET_MESSAGE = "If an account exists for that email, a reset code has been sent.";
const INVALID_PASSWORD_RESET_MESSAGE = "The code is invalid or expired. Request a new code and try again.";
let databaseConnectPromise;
mongoose.connection.on("disconnected", () => {
  databaseConnectPromise = undefined;
});

class ApiError extends Error {
  constructor(status, code, message, fieldErrors) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function plain(document) {
  if (!document) return document;
  const value = typeof document.toObject === "function" ? document.toObject() : document;
  const { _id, __v, ...result } = value;
  return result;
}

async function requireStorage() {
  if (process.env.NODE_ENV === "production" && (!process.env.WEB_ORIGIN || allowedOrigins.length === 0)) {
    throw new ApiError(503, "CONFIGURATION_ERROR", "WEB_ORIGIN must contain the deployed storefront origin.");
  }
  if (!process.env.MONGODB_URI) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(503, "DATABASE_UNAVAILABLE", "MONGODB_URI is required in production.");
    }
    return false;
  }
  if (mongoose.connection.readyState === 1) return true;
  if (!databaseConnectPromise) {
    databaseConnectPromise = mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
      .then(seedCatalog)
      .then(() => true)
      .catch((error) => {
        databaseConnectPromise = undefined;
        throw error;
      });
  }
  return databaseConnectPromise;
}

function createMemoryCart(sessionId) {
  return { cartId: randomUUID(), sessionId, lines: [], currency: "INR", updatedAt: new Date() };
}

async function getCart(sessionId) {
  if (!(await requireStorage())) {
    if (!memoryCarts.has(sessionId)) memoryCarts.set(sessionId, createMemoryCart(sessionId));
    return memoryCarts.get(sessionId);
  }
  return Cart.findOneAndUpdate(
    { sessionId },
    { $setOnInsert: { cartId: randomUUID(), sessionId, lines: [], currency: "INR", updatedAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
}

async function saveCart(cart) {
  if (!(await requireStorage())) {
    memoryCarts.set(cart.sessionId, cart);
    return cart;
  }
  const updated = await Cart.findOneAndUpdate(
    { sessionId: cart.sessionId },
    { $set: { cartId: cart.cartId, lines: cart.lines, currency: cart.currency, updatedAt: new Date() } },
    { new: true, runValidators: true }
  ).lean();
  return updated;
}

async function getProducts(type) {
  if (!(await requireStorage())) return type ? products.filter((item) => item.productType === type) : products;
  const query = type ? { productType: type } : {};
  return (await Product.find(query).sort({ name: 1 }).lean()).map(plain);
}

async function getProductById(id) {
  if (!(await requireStorage())) return products.find((item) => item.id === id);
  return plain(await Product.findOne({ id }).lean());
}

async function getProductBySlug(slug) {
  if (!(await requireStorage())) return products.find((item) => item.slug === slug);
  return plain(await Product.findOne({ slug }).lean());
}

function sessionIdFor(req, res) {
  const sessionId = req.auth.sub;
  res.setHeader("X-Session-Id", sessionId);
  return sessionId;
}

async function cartWithTotals(cart) {
  const catalog = (await getProducts()).filter((product) => product.status === "PUBLISHED");
  let subtotalPaise = 0;
  const lines = cart.lines.map((line) => {
    const product = catalog.find((item) => item.id === line.productId);
    if (!product) throw new ApiError(409, "PRODUCT_UNAVAILABLE", "A product in this cart is no longer available.");
    subtotalPaise += product.pricePaise * line.quantity;
    return { ...line, name: product.name, pricePaise: product.pricePaise, status: product.status };
  });
  const shippingPaise = subtotalPaise > 99900 ? 0 : 9900;
  return {
    id: cart.cartId,
    lines,
    currency: cart.currency,
    updatedAt: cart.updatedAt,
    subtotalPaise,
    shippingPaise,
    totalPaise: subtotalPaise + shippingPaise
  };
}

function publicUser(user, role = "customer") {
  return { userId: user.userId, name: user.name, email: user.email, role, createdAt: user.createdAt };
}

async function findUserByEmail(email) {
  if (!(await requireStorage())) return memoryUsers.get(email);
  return User.findOne({ email }).select("+passwordSalt +passwordHash").lean();
}

async function findPasswordReset(email) {
  if (!(await requireStorage())) return memoryPasswordResets.get(email);
  return PasswordReset.findOne({ email }).lean();
}

async function savePasswordReset(challenge) {
  if (!(await requireStorage())) {
    memoryPasswordResets.set(challenge.email, challenge);
    return challenge;
  }
  return PasswordReset.findOneAndUpdate(
    { email: challenge.email },
    { $set: challenge },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
}

async function deletePasswordReset(email, otpHash) {
  if (!(await requireStorage())) {
    if (memoryPasswordResets.get(email)?.otpHash === otpHash) memoryPasswordResets.delete(email);
    return;
  }
  await PasswordReset.deleteOne({ email, otpHash });
}

async function incrementPasswordResetAttempts(email, now) {
  if (!(await requireStorage())) {
    const challenge = memoryPasswordResets.get(email);
    if (challenge && challenge.expiresAt.getTime() > now && challenge.attempts < PASSWORD_RESET_MAX_ATTEMPTS) {
      challenge.attempts += 1;
    }
    return;
  }
  await PasswordReset.updateOne(
    { email, expiresAt: { $gt: new Date(now) }, attempts: { $lt: PASSWORD_RESET_MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }
  );
}

async function consumePasswordReset(email, otpHash, now) {
  if (!(await requireStorage())) {
    const challenge = memoryPasswordResets.get(email);
    if (!challenge || challenge.otpHash !== otpHash ||
        challenge.expiresAt.getTime() <= now || challenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
      return false;
    }
    memoryPasswordResets.delete(email);
    return true;
  }
  const consumed = await PasswordReset.findOneAndDelete({
    email,
    otpHash,
    expiresAt: { $gt: new Date(now) },
    attempts: { $lt: PASSWORD_RESET_MAX_ATTEMPTS }
  }).lean();
  return Boolean(consumed);
}

async function recordActivity(userId, type, details = "") {
  const activity = {
    activityId: randomUUID(),
    userId,
    type,
    details: String(details).slice(0, 240),
    createdAt: new Date()
  };
  if (await requireStorage()) await Activity.create(activity);
  else {
    memoryActivities.push(activity);
    if (memoryActivities.length > 10000) memoryActivities.shift();
  }
}

function authTokenFromRequest(req) {
  const bearer = req.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) return bearer;
  const cookie = req.get("Cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith("barko-auth="));
  return cookie?.slice("barko-auth=".length);
}

function validMediaUrl(value) {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") && !value.includes("\\")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validateContentEntry(input) {
  const page = typeof input?.page === "string" ? input.page : "";
  const pageHeading = typeof input?.pageHeading === "string" ? input.pageHeading.trim() : "";
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const summary = typeof input?.summary === "string" ? input.summary.trim() : "";
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  const imageUrl = typeof input?.imageUrl === "string" ? input.imageUrl.trim() : "";
  const status = input?.status === "published" ? "published" : input?.status === "draft" ? "draft" : "";
  const requestedSlug = typeof input?.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const slug = requestedSlug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!contentPages.includes(page)) throw new ApiError(422, "INVALID_CONTENT", "Choose a valid website page.");
  if (title.length < 3 || title.length > 120) throw new ApiError(422, "INVALID_CONTENT", "Titles must be between 3 and 120 characters.");
  if (pageHeading.length > 120) throw new ApiError(422, "INVALID_CONTENT", "Page headings cannot be longer than 120 characters.");
  if (summary.length < 1 || summary.length > 300) throw new ApiError(422, "INVALID_CONTENT", "Summaries must be between 1 and 300 characters.");
  if (body.length < 1 || body.length > 5000) throw new ApiError(422, "INVALID_CONTENT", "Content must be between 1 and 5,000 characters.");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 120) {
    throw new ApiError(422, "INVALID_CONTENT", "Use a URL-friendly slug with letters, numbers and hyphens.");
  }
  if (imageUrl.length > 500 || !validMediaUrl(imageUrl)) {
    throw new ApiError(422, "INVALID_CONTENT", "Media must be a site-relative path or a secure HTTPS URL.");
  }
  if (!status) throw new ApiError(422, "INVALID_CONTENT", "Choose whether this content is a draft or published.");
  return { page, pageHeading, slug, title, summary, body, imageUrl, status };
}

function validateProductEntry(input, id = input?.id || randomUUID()) {
  const slug = typeof input?.slug === "string" ? input.slug.trim().toLowerCase() : "";
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const species = typeof input?.species === "string" ? input.species : "";
  const productType = typeof input?.productType === "string" ? input.productType : "";
  const status = typeof input?.status === "string" ? input.status : "";
  const shortDescription = typeof input?.shortDescription === "string" ? input.shortDescription.trim() : "";
  const pricePaise = Number(input?.pricePaise);
  const packSize = typeof input?.packSize === "string" ? input.packSize.trim() : "";
  const image = typeof input?.image === "string" ? input.image.trim() : "";
  const approved = input?.approved;
  const disclaimer = typeof input?.disclaimer === "string" ? input.disclaimer.trim() : "";
  if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(id) || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ApiError(422, "INVALID_PRODUCT", "Product IDs and slugs must use URL-safe letters, numbers and hyphens.");
  }
  if (name.length < 2 || name.length > 100 || species !== "DOG" ||
      !["DENTAL_CHEW", "WATER_ADDITIVE"].includes(productType) ||
      !["PUBLISHED", "DRAFT"].includes(status)) {
    throw new ApiError(422, "INVALID_PRODUCT", "Enter a valid product name, type, species and publishing status.");
  }
  if (!Number.isSafeInteger(pricePaise) || pricePaise < 0 || pricePaise > 1000000000) {
    throw new ApiError(422, "INVALID_PRODUCT", "Price must be a non-negative INR amount within the supported range.");
  }
  if (shortDescription.length < 1 || shortDescription.length > 500 ||
      packSize.length < 1 || packSize.length > 50 ||
      disclaimer.length < 1 || disclaimer.length > 300) {
    throw new ApiError(422, "INVALID_PRODUCT", "Description, pack size or disclaimer is invalid.");
  }
  if (image.length > 500 || !validMediaUrl(image)) {
    throw new ApiError(422, "INVALID_PRODUCT", "Product imagery must use a site-relative path or a secure HTTPS URL.");
  }
  if (typeof approved !== "boolean") throw new ApiError(422, "INVALID_PRODUCT", "Product review status must be selected.");
  return {
    id,
    slug,
    name,
    species,
    productType,
    status,
    shortDescription,
    pricePaise,
    currency: "INR",
    packSize,
    image,
    approved,
    disclaimer
  };
}

async function getSiteContent(page, includeDrafts = false) {
  const query = { page, ...(includeDrafts ? {} : { status: "published" }) };
  if (await requireStorage()) return (await SiteContent.find(query).sort({ updatedAt: -1 }).lean()).map(plain);
  return memorySiteContent
    .filter((entry) => entry.page === page && (includeDrafts || entry.status === "published"))
    .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime());
}

async function getAllSiteContent() {
  if (await requireStorage()) return (await SiteContent.find().sort({ updatedAt: -1 }).lean()).map(plain);
  return [...memorySiteContent].sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime());
}

async function getSiteContentById(id) {
  if (await requireStorage()) return plain(await SiteContent.findOne({ id }).lean());
  return memorySiteContent.find((entry) => entry.id === id);
}

async function saveSiteContent(entry) {
  if (await requireStorage()) {
    const saved = await SiteContent.findOneAndUpdate(
      { id: entry.id },
      { $set: entry },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return plain(saved);
  }
  const index = memorySiteContent.findIndex((item) => item.id === entry.id);
  if (index === -1) memorySiteContent.push(entry);
  else memorySiteContent[index] = entry;
  return entry;
}

async function removeSiteContent(id) {
  if (await requireStorage()) {
    const result = await SiteContent.deleteOne({ id });
    return result.deletedCount > 0;
  }
  const index = memorySiteContent.findIndex((entry) => entry.id === id);
  if (index < 0) return false;
  memorySiteContent.splice(index, 1);
  return true;
}

async function storeSubmission(submission) {
  if (await requireStorage()) await SiteSubmission.create(submission);
  else {
    memorySiteSubmissions.unshift(submission);
    if (memorySiteSubmissions.length > 1000) memorySiteSubmissions.pop();
  }
}

app.use((req, res, next) => {
  const suppliedId = req.get("X-Request-Id");
  req.requestId = suppliedId && suppliedId.length <= 128 ? suppliedId : randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
});

app.get("/api/v1/health", asyncRoute(async (_req, res) => {
  if (process.env.MONGODB_URI) await requireStorage();
  const databaseConnected = mongoose.connection.readyState === 1;
  const ready = Boolean(process.env.MONGODB_URI) ? databaseConnected : process.env.NODE_ENV !== "production";
  res.status(ready ? 200 : 503).json({
    data: {
      ok: ready,
      database: databaseConnected ? "connected" : process.env.NODE_ENV === "production" ? "disconnected" : "memory"
    }
  });
}));

app.post("/api/v1/auth/register", asyncRoute(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (name.length < 2 || name.length > 80) throw new ApiError(422, "INVALID_NAME", "Enter a name between 2 and 80 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(422, "INVALID_EMAIL", "Enter a valid email address.");
  }
  if (password.length < 6 || password.length > 128) {
    throw new ApiError(422, "INVALID_PASSWORD", "Use a password between 6 and 128 characters.");
  }
  if (process.env.ADMIN_EMAIL && email === process.env.ADMIN_EMAIL.trim().toLowerCase()) {
    throw new ApiError(409, "EMAIL_UNAVAILABLE", "This email address cannot be registered.");
  }
  if (await findUserByEmail(email)) throw new ApiError(409, "EMAIL_IN_USE", "An account with this email already exists.");
  const passwordData = await hashPassword(password);
  const user = {
    userId: randomUUID(),
    name,
    email,
    passwordSalt: passwordData.salt,
    passwordHash: passwordData.hash,
    createdAt: new Date()
  };
  if (await requireStorage()) {
    try {
      await User.create(user);
    } catch (error) {
      if (error?.code === 11000) throw new ApiError(409, "EMAIL_IN_USE", "An account with this email already exists.");
      throw error;
    }
  } else {
    memoryUsers.set(email, user);
  }
  const token = createAuthToken(publicUser(user));
  await recordActivity(user.userId, "account.created");
  res.status(201).json({ data: { token, user: publicUser(user) } });
}));

app.post("/api/v1/auth/login", asyncRoute(async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) throw new ApiError(422, "INVALID_CREDENTIALS", "Enter your email and password.");

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && email === adminEmail && secureStringEqual(password, adminPassword)) {
    const user = { userId: "environment-admin", name: "Store admin", email, role: "admin" };
    const token = createAuthToken(user);
    await recordActivity(user.userId, "admin.signed_in");
    res.json({ data: { token, user: publicUser(user, "admin") } });
    return;
  }

  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }
  const token = createAuthToken(publicUser(user));
  await recordActivity(user.userId, "account.signed_in");
  res.json({ data: { token, user: publicUser(user) } });
}));

app.post("/api/v1/auth/password-reset/request", asyncRoute(async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(422, "INVALID_EMAIL", "Enter a valid email address.");
  }
  if (!isPasswordResetEmailConfigured()) {
    throw new ApiError(503, "EMAIL_DELIVERY_NOT_CONFIGURED", "Password reset email delivery is not configured.");
  }

  const responseData = {
    message: PASSWORD_RESET_MESSAGE,
    expiresInSeconds: 60,
    resendAfterSeconds: 60
  };
  const user = await findUserByEmail(email);
  if (!user) {
    res.status(202).json({ data: responseData });
    return;
  }

  const now = Date.now();
  const existing = await findPasswordReset(email);
  if (existing && new Date(existing.resendAt).getTime() > now) {
    res.status(202).json({ data: responseData });
    return;
  }

  const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const otpHash = hashPasswordResetOtp(email, otp);
  const challenge = {
    email,
    otpHash,
    expiresAt: new Date(now + PASSWORD_RESET_TTL_MS),
    resendAt: new Date(now + PASSWORD_RESET_TTL_MS),
    attempts: 0
  };
  await savePasswordReset(challenge);

  try {
    await app.locals.sendPasswordResetEmail({ to: email, otp });
  } catch (error) {
    await deletePasswordReset(email, otpHash);
    const deliveryError = new ApiError(503, "EMAIL_DELIVERY_FAILED", "Password reset email could not be sent.");
    deliveryError.cause = error;
    throw deliveryError;
  }

  res.status(202).json({ data: responseData });
}));

app.post("/api/v1/auth/password-reset/confirm", asyncRoute(async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new ApiError(422, "INVALID_EMAIL", "Enter a valid email address.");
  }
  if (!/^\d{6}$/.test(otp)) throw new ApiError(422, "INVALID_RESET_CODE", INVALID_PASSWORD_RESET_MESSAGE);
  if (password.length < 6 || password.length > 128) {
    throw new ApiError(422, "INVALID_PASSWORD", "Use a password between 6 and 128 characters.");
  }

  const user = await findUserByEmail(email);
  const challenge = user ? await findPasswordReset(email) : null;
  const now = Date.now();
  if (!challenge || new Date(challenge.expiresAt).getTime() <= now ||
      challenge.attempts >= PASSWORD_RESET_MAX_ATTEMPTS) {
    throw new ApiError(400, "INVALID_RESET_CODE", INVALID_PASSWORD_RESET_MESSAGE);
  }

  const otpHash = hashPasswordResetOtp(email, otp);
  if (!secureStringEqual(challenge.otpHash, otpHash)) {
    await incrementPasswordResetAttempts(email, now);
    throw new ApiError(400, "INVALID_RESET_CODE", INVALID_PASSWORD_RESET_MESSAGE);
  }
  if (!(await consumePasswordReset(email, challenge.otpHash, now))) {
    throw new ApiError(400, "INVALID_RESET_CODE", INVALID_PASSWORD_RESET_MESSAGE);
  }

  const passwordData = await hashPassword(password);
  if (await requireStorage()) {
    const result = await User.updateOne(
      { email },
      { $set: { passwordSalt: passwordData.salt, passwordHash: passwordData.hash } }
    );
    if (result.matchedCount !== 1) {
      throw new ApiError(400, "INVALID_RESET_CODE", INVALID_PASSWORD_RESET_MESSAGE);
    }
  } else {
    user.passwordSalt = passwordData.salt;
    user.passwordHash = passwordData.hash;
    memoryUsers.set(email, user);
  }
  await recordActivity(user.userId, "account.password_reset");
  res.json({ data: { message: "Password updated. You can now sign in." } });
}));

app.get("/api/v1/content", asyncRoute(async (req, res) => {
  const page = typeof req.query.page === "string" ? req.query.page : "";
  if (!contentPages.includes(page)) throw new ApiError(422, "INVALID_CONTENT_PAGE", "Choose a valid website page.");
  res.json({ data: await getSiteContent(page) });
}));

app.post("/api/v1/contact", asyncRoute(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const subject = typeof req.body?.subject === "string" ? req.body.subject.trim() : "";
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (name.length < 2 || name.length > 80) throw new ApiError(422, "INVALID_SUBMISSION", "Enter a name between 2 and 80 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new ApiError(422, "INVALID_SUBMISSION", "Enter a valid email address.");
  if (subject.length < 2 || subject.length > 120) throw new ApiError(422, "INVALID_SUBMISSION", "Enter a subject between 2 and 120 characters.");
  if (message.length < 10 || message.length > 2000) throw new ApiError(422, "INVALID_SUBMISSION", "Messages must be between 10 and 2,000 characters.");
  await storeSubmission({ id: randomUUID(), type: "contact", name, email, subject, message, resumeUrl: "", createdAt: new Date() });
  res.status(201).json({ data: { message: "Thanks for getting in touch. Your enquiry has been received." } });
}));

app.post("/api/v1/careers/apply", asyncRoute(async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const subject = typeof req.body?.position === "string" ? req.body.position.trim() : "";
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  const resumeUrl = typeof req.body?.resumeUrl === "string" ? req.body.resumeUrl.trim() : "";
  if (name.length < 2 || name.length > 80) throw new ApiError(422, "INVALID_SUBMISSION", "Enter a name between 2 and 80 characters.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new ApiError(422, "INVALID_SUBMISSION", "Enter a valid email address.");
  if (subject.length < 2 || subject.length > 120) throw new ApiError(422, "INVALID_SUBMISSION", "Enter an area of interest between 2 and 120 characters.");
  if (message.length < 10 || message.length > 2000) throw new ApiError(422, "INVALID_SUBMISSION", "Your note must be between 10 and 2,000 characters.");
  if (resumeUrl.length > 500 || (resumeUrl && !validHttpsUrl(resumeUrl))) {
    throw new ApiError(422, "INVALID_SUBMISSION", "Portfolio links must use HTTPS.");
  }
  await storeSubmission({ id: randomUUID(), type: "application", name, email, subject, message, resumeUrl, createdAt: new Date() });
  res.status(201).json({ data: { message: "Thanks for your interest. Your application has been received." } });
}));

app.use("/api/v1", (req, res, next) => {
  const token = authTokenFromRequest(req);
  const claims = token ? verifyAuthToken(token) : null;
  const publicCatalogRead = req.method === "GET" &&
    (req.path === "/products" || req.path.startsWith("/products/"));
  if (publicCatalogRead) {
    if (claims) req.auth = claims;
    next();
    return;
  }
  if (!claims) {
    res.status(401).json({ error: { code: "AUTHENTICATION_REQUIRED", message: "Sign in to continue.", requestId: req.requestId } });
    return;
  }
  if (req.path.startsWith("/admin") && claims.role !== "admin") {
    res.status(403).json({ error: { code: "ADMIN_REQUIRED", message: "Admin access is required.", requestId: req.requestId } });
    return;
  }
  if (!req.path.startsWith("/admin") && claims.role !== "customer" &&
      !["/auth/logout", "/activity"].includes(req.path)) {
    res.status(403).json({ error: { code: "CUSTOMER_REQUIRED", message: "A customer account is required.", requestId: req.requestId } });
    return;
  }
  req.auth = claims;
  next();
});

app.get("/api/v1/auth/me", (req, res) => {
  res.json({ data: { user: { userId: req.auth.sub, name: req.auth.name, email: req.auth.email, role: req.auth.role } } });
});

app.post("/api/v1/auth/logout", asyncRoute(async (req, res) => {
  await recordActivity(req.auth.sub, "account.signed_out");
  res.json({ data: { ok: true } });
}));

app.post("/api/v1/activity", asyncRoute(async (req, res) => {
  const route = typeof req.body?.route === "string" ? req.body.route : "";
  if (!route.startsWith("/") || route.startsWith("//") || route.length > 200) {
    throw new ApiError(422, "INVALID_ACTIVITY", "The page activity is invalid.");
  }
  await recordActivity(req.auth.sub, "page.viewed", route);
  res.status(201).json({ data: { recorded: true } });
}));

app.get("/api/v1/products", asyncRoute(async (req, res) => {
  const type = String(req.query.type || "");
  if (req.auth) await recordActivity(req.auth.sub, "catalog.viewed", type);
  res.json({ data: (await getProducts(type)).filter((product) => product.status === "PUBLISHED") });
}));

app.get("/api/v1/products/:slug", asyncRoute(async (req, res) => {
  const product = await getProductBySlug(req.params.slug);
  if (!product || product.status !== "PUBLISHED") throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  if (req.auth) await recordActivity(req.auth.sub, "product.viewed", product.name);
  res.json({ data: product });
}));

app.get("/api/v1/admin/overview", asyncRoute(async (_req, res) => {
  const catalog = await getProducts();
  let orderCount = memoryOrders.length;
  let cartCount = [...memoryCarts.values()].filter((cart) => cart.lines.length > 0).length;
  let demoOrderValuePaise = memoryOrders.reduce((total, order) => total + order.totalPaise, 0);
  let customerCount = memoryUsers.size;
  let activityCount = memoryActivities.length;
  if (await requireStorage()) {
    const [orderTotals, storedCartCount, storedCustomerCount, storedActivityCount] = await Promise.all([
      Order.aggregate([{ $group: { _id: null, count: { $sum: 1 }, valuePaise: { $sum: "$totalPaise" } } }]),
      Cart.countDocuments({ "lines.0": { $exists: true } }),
      User.countDocuments(),
      Activity.countDocuments()
    ]);
    orderCount = orderTotals[0]?.count || 0;
    demoOrderValuePaise = orderTotals[0]?.valuePaise || 0;
    cartCount = storedCartCount;
    customerCount = storedCustomerCount;
    activityCount = storedActivityCount;
  }
  res.json({
    data: {
      catalogCount: catalog.length,
      publishedCount: catalog.filter((product) => product.status === "PUBLISHED").length,
      pendingReviewCount: catalog.filter((product) => !product.approved).length,
      orderCount,
      cartCount,
      customerCount,
      activityCount,
      demoOrderValuePaise,
      storageMode: mongoose.connection.readyState === 1 ? "MongoDB" : "In-memory demo"
    }
  });
}));

app.get("/api/v1/admin/customers", asyncRoute(async (_req, res) => {
  const customers = (await requireStorage()
    ? await User.find().select("userId name email createdAt").sort({ createdAt: -1 }).lean()
    : [...memoryUsers.values()].sort((left, right) => right.createdAt - left.createdAt))
    .map((user) => publicUser(user));
  res.json({ data: customers });
}));

app.get("/api/v1/admin/activity", asyncRoute(async (_req, res) => {
  const activities = await (await requireStorage()
    ? Activity.find().sort({ createdAt: -1 }).limit(200).lean()
    : [...memoryActivities].reverse().slice(0, 200));
  const userIds = [...new Set(activities.map((item) => item.userId).filter((id) => id !== "environment-admin"))];
  const users = await (await requireStorage()
    ? User.find({ userId: { $in: userIds } }).select("userId name email").lean()
    : [...memoryUsers.values()].filter((user) => userIds.includes(user.userId)));
  const usersById = new Map(users.map((user) => [user.userId, { name: user.name, email: user.email }]));
  res.json({
    data: activities.map((item) => ({
      activityId: item.activityId,
      type: item.type,
      details: item.details,
      createdAt: item.createdAt,
      user: usersById.get(item.userId) || (item.userId === "environment-admin" ? { name: "Store admin", email: process.env.ADMIN_EMAIL || "" } : { name: "Unknown account", email: "" })
    }))
  });
}));

app.get("/api/v1/admin/products", asyncRoute(async (_req, res) => {
  res.json({ data: await getProducts() });
}));

app.post("/api/v1/admin/products", asyncRoute(async (req, res) => {
  const product = validateProductEntry(req.body);
  const catalog = await getProducts();
  if (catalog.some((item) => item.id === product.id || item.slug === product.slug)) {
    throw new ApiError(409, "PRODUCT_EXISTS", "A product with that ID or slug already exists.");
  }
  const saved = await (await requireStorage() ? Product.create(product) : Promise.resolve(product));
  if (!(await requireStorage())) products.push(saved);
  res.status(201).json({ data: plain(saved) });
}));

app.patch("/api/v1/admin/products/:id", asyncRoute(async (req, res) => {
  const existing = await getProductById(req.params.id);
  if (!existing) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  const product = validateProductEntry({ ...existing, ...req.body }, existing.id);
  const catalog = await getProducts();
  if (catalog.some((item) => item.id !== product.id && item.slug === product.slug)) {
    throw new ApiError(409, "PRODUCT_EXISTS", "A product with that slug already exists.");
  }
  let saved;
  if (await requireStorage()) {
    saved = plain(await Product.findOneAndUpdate(
      { id: product.id },
      { $set: product },
      { new: true, runValidators: true }
    ).lean());
  } else {
    const index = products.findIndex((item) => item.id === product.id);
    products[index] = product;
    saved = product;
  }
  res.json({ data: saved });
}));

app.delete("/api/v1/admin/products/:id", asyncRoute(async (req, res) => {
  if (await requireStorage()) {
    const result = await Product.deleteOne({ id: req.params.id });
    if (!result.deletedCount) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  } else {
    const index = products.findIndex((item) => item.id === req.params.id);
    if (index < 0) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    products.splice(index, 1);
  }
  res.json({ data: { deleted: true } });
}));

app.get("/api/v1/admin/content", asyncRoute(async (req, res) => {
  const page = typeof req.query.page === "string" ? req.query.page : "";
  if (page && !contentPages.includes(page)) throw new ApiError(422, "INVALID_CONTENT_PAGE", "Choose a valid website page.");
  res.json({ data: page ? await getSiteContent(page, true) : await getAllSiteContent() });
}));

app.post("/api/v1/admin/content", asyncRoute(async (req, res) => {
  const content = validateContentEntry(req.body);
  if ((await getAllSiteContent()).some((item) => item.slug === content.slug)) {
    throw new ApiError(409, "CONTENT_SLUG_IN_USE", "That content slug is already in use.");
  }
  const now = new Date();
  const saved = await saveSiteContent({ id: randomUUID(), ...content, createdAt: now, updatedAt: now });
  res.status(201).json({ data: saved });
}));

app.patch("/api/v1/admin/content/:id", asyncRoute(async (req, res) => {
  const existing = await getSiteContentById(req.params.id);
  if (!existing) throw new ApiError(404, "CONTENT_NOT_FOUND", "Content entry not found.");
  const content = validateContentEntry({ ...existing, ...req.body });
  if ((await getAllSiteContent()).some((item) => item.id !== existing.id && item.slug === content.slug)) {
    throw new ApiError(409, "CONTENT_SLUG_IN_USE", "That content slug is already in use.");
  }
  const saved = await saveSiteContent({ ...existing, ...content, updatedAt: new Date() });
  res.json({ data: saved });
}));

app.delete("/api/v1/admin/content/:id", asyncRoute(async (req, res) => {
  if (!(await removeSiteContent(req.params.id))) throw new ApiError(404, "CONTENT_NOT_FOUND", "Content entry not found.");
  res.json({ data: { deleted: true } });
}));

app.get("/api/v1/admin/submissions", asyncRoute(async (_req, res) => {
  const submissions = await (await requireStorage()
    ? SiteSubmission.find().sort({ createdAt: -1 }).limit(200).lean()
    : [...memorySiteSubmissions]);
  res.json({ data: submissions.map(plain) });
}));

app.delete("/api/v1/admin/submissions/:id", asyncRoute(async (req, res) => {
  if (await requireStorage()) {
    const result = await SiteSubmission.deleteOne({ id: req.params.id });
    if (!result.deletedCount) throw new ApiError(404, "SUBMISSION_NOT_FOUND", "Submission not found.");
  } else {
    const index = memorySiteSubmissions.findIndex((item) => item.id === req.params.id);
    if (index < 0) throw new ApiError(404, "SUBMISSION_NOT_FOUND", "Submission not found.");
    memorySiteSubmissions.splice(index, 1);
  }
  res.json({ data: { deleted: true } });
}));

app.get("/api/v1/admin/orders", asyncRoute(async (_req, res) => {
  const orders = await (await requireStorage()
    ? Order.find().sort({ createdAt: -1 }).lean()
    : [...memoryOrders].reverse());
  const userIds = [...new Set(orders.map((order) => order.userId).filter(Boolean))];
  const users = await (await requireStorage()
    ? User.find({ userId: { $in: userIds } }).select("userId name email").lean()
    : [...memoryUsers.values()].filter((user) => userIds.includes(user.userId)));
  const usersById = new Map(users.map((user) => [user.userId, { name: user.name, email: user.email }]));
  res.json({
    data: orders.map((order) => {
      const value = plain(order);
      return { ...value, customer: usersById.get(value.userId) || { name: "Unknown account", email: "" } };
    })
  });
}));

app.post("/api/v1/selector/evaluate", asyncRoute(async (req, res) => {
  const { species = "", weightKg, format } = req.body || {};
  if (species !== "DOG") throw new ApiError(422, "NO_MATCH", "This demo is available only for dogs.");
  if (!Number.isFinite(Number(weightKg)) || Number(weightKg) <= 0) {
    throw new ApiError(422, "INVALID_INPUT", "Enter a valid dog weight.", { weightKg: "A positive weight is required." });
  }
  const match = format === "WATER_ADDITIVE" ? products[1] : products[0];
  await recordActivity(req.auth.sub, "selector.evaluated", String(weightKg));
  res.json({
    data: {
      matchedVariantId: match.id,
      ruleVersion: "demo-v1",
      eligibilityText: "Demo result only — final eligibility has not been approved.",
      warnings: ["Synthetic data; do not use for a real purchase decision."]
    }
  });
}));

app.get("/api/v1/cart", asyncRoute(async (req, res) => {
  const cart = await getCart(sessionIdFor(req, res));
  res.json({ data: await cartWithTotals(cart) });
}));

app.post("/api/v1/cart", asyncRoute(async (req, res) => {
  const { productId, quantity = 1 } = req.body || {};
  if (typeof productId !== "string" || productId.length === 0) {
    throw new ApiError(422, "INVALID_VARIANT", "Product is unavailable.");
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    throw new ApiError(422, "INVALID_QUANTITY", "Quantity must be a whole number from 1 to 10.");
  }
  const product = await getProductById(productId);
  if (!product) throw new ApiError(422, "INVALID_VARIANT", "Product is unavailable.");
  const sessionId = sessionIdFor(req, res);
  const cart = await getCart(sessionId);
  const existing = cart.lines.find((line) => line.productId === productId);
  if (existing) existing.quantity = Math.min(10, existing.quantity + quantity);
  else cart.lines.push({ lineId: randomUUID(), productId, quantity });
  cart.updatedAt = new Date();
  await saveCart(cart);
  await recordActivity(req.auth.sub, "cart.item_added", `${product.name} × ${quantity}`);
  res.json({ data: await cartWithTotals(cart) });
}));

app.patch("/api/v1/cart/items/:lineId", asyncRoute(async (req, res) => {
  const { quantity } = req.body || {};
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    throw new ApiError(422, "INVALID_QUANTITY", "Quantity must be a whole number from 1 to 10.");
  }
  const sessionId = sessionIdFor(req, res);
  const cart = await getCart(sessionId);
  const line = cart.lines.find((item) => item.lineId === req.params.lineId);
  if (!line) throw new ApiError(404, "LINE_NOT_FOUND", "Cart line not found.");
  line.quantity = quantity;
  cart.updatedAt = new Date();
  await saveCart(cart);
  await recordActivity(req.auth.sub, "cart.item_updated", `${line.productId} × ${quantity}`);
  res.json({ data: await cartWithTotals(cart) });
}));

app.delete("/api/v1/cart/items/:lineId", asyncRoute(async (req, res) => {
  const sessionId = sessionIdFor(req, res);
  const cart = await getCart(sessionId);
  cart.lines = cart.lines.filter((item) => item.lineId !== req.params.lineId);
  cart.updatedAt = new Date();
  await saveCart(cart);
  await recordActivity(req.auth.sub, "cart.item_removed", req.params.lineId);
  res.json({ data: await cartWithTotals(cart) });
}));

app.post("/api/v1/checkout/quote", asyncRoute(async (req, res) => {
  const cart = await cartWithTotals(await getCart(sessionIdFor(req, res)));
  res.json({
    data: {
      quoteId: randomUUID(),
      cartHash: randomUUID(),
      ...cart,
      validUntil: new Date(Date.now() + 15 * 60 * 1000).toISOString()
    }
  });
}));

app.post("/api/v1/checkout/orders", asyncRoute(async (req, res) => {
  const sessionId = sessionIdFor(req, res);
  const storedCart = await getCart(sessionId);
  const cart = await cartWithTotals(storedCart);
  if (!cart.lines.length) throw new ApiError(422, "EMPTY_CART", "Add a product before checkout.");

  const order = {
    orderId: `BRK-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`,
    userId: req.auth.sub,
    status: "DEMO_CREATED",
    lines: cart.lines.map(({ productId, name, quantity, pricePaise }) => ({ productId, name, quantity, pricePaise })),
    subtotalPaise: cart.subtotalPaise,
    shippingPaise: cart.shippingPaise,
    totalPaise: cart.totalPaise,
    currency: cart.currency,
    createdAt: new Date()
  };
  if (await requireStorage()) await Order.create(order);
  else memoryOrders.push(order);
  await recordActivity(req.auth.sub, "checkout.demo_order_created", order.orderId);
  storedCart.lines = [];
  storedCart.updatedAt = new Date();
  await saveCart(storedCart);
  res.status(201).json({
    data: {
      orderId: order.orderId,
      status: order.status,
      totalPaise: order.totalPaise,
      nextAction: "Payment is not configured; this demo order is not payable."
    }
  });
}));

app.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "Endpoint not found.")));

app.use((error, req, res, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON.", requestId: req.requestId } });
  }
  const status = error instanceof ApiError ? error.status : 500;
  if (status >= 500) console.error({ requestId: req.requestId, error });
  res.status(status).json({
    error: {
      code: error instanceof ApiError ? error.code : "INTERNAL_ERROR",
      message: status >= 500 ? "An unexpected server error occurred." : error.message,
      ...(error instanceof ApiError && error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
      requestId: req.requestId
    }
  });
});

async function seedCatalog() {
  await Product.bulkWrite(products.map((product) => ({
    updateOne: {
      filter: { id: product.id },
      update: { $setOnInsert: product },
      upsert: true
    }
  })));
  if (await SiteContent.countDocuments() === 0) {
    await SiteContent.insertMany(defaultSiteContent.map((entry) => ({
      ...entry,
      createdAt: new Date(),
      updatedAt: new Date()
    })));
  }
}

export async function start() {
  if (process.env.NODE_ENV === "production" && !process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required in production.");
  }
  if (process.env.NODE_ENV === "production" && (!process.env.WEB_ORIGIN || allowedOrigins.length === 0)) {
    throw new Error("WEB_ORIGIN must contain at least one deployed storefront origin.");
  }
  if (process.env.NODE_ENV === "production" && (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32)) {
    throw new Error("AUTH_SECRET must contain at least 32 characters in production.");
  }
  if (process.env.NODE_ENV === "production" &&
      (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 6)) {
    throw new Error("Configure ADMIN_EMAIL and an ADMIN_PASSWORD of at least 6 characters in production.");
  }
  if (process.env.MONGODB_URI) await requireStorage();
  const port = Number(process.env.PORT || 4000);
  const server = app.listen(port, "0.0.0.0", () => console.log(`Barko API listening on port ${port}`));
  const shutdown = async () => {
    server.close(async () => {
      if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  start().catch((error) => {
    console.error("Barko API failed to start:", error);
    process.exit(1);
  });
}

export { app };
export default app;
