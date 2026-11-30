import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import { Cart, Order, Product } from "./models.js";

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env");
if (existsSync(envPath)) dotenv.config({ path: envPath });

const app = express();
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
    image: "/products/chew.svg",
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
    image: "/products/additive.svg",
    approved: false,
    disclaimer: "SYNTHETIC DEMO — unapproved product concept"
  }
];

const memoryCarts = new Map();
const memoryOrders = [];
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
  const suppliedId = req.get("X-Session-Id");
  if (suppliedId && (suppliedId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(suppliedId))) {
    throw new ApiError(400, "INVALID_SESSION_ID", "The session ID is invalid.");
  }
  const sessionId = suppliedId || randomUUID();
  res.setHeader("X-Session-Id", sessionId);
  return sessionId;
}

async function cartWithTotals(cart) {
  const catalog = await getProducts();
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

app.get("/api/v1/products", asyncRoute(async (req, res) => {
  const type = String(req.query.type || "");
  res.json({ data: await getProducts(type) });
}));

app.get("/api/v1/products/:slug", asyncRoute(async (req, res) => {
  const product = await getProductBySlug(req.params.slug);
  if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  res.json({ data: product });
}));

app.post("/api/v1/selector/evaluate", (req, res, next) => {
  try {
    const { species = "", weightKg, format } = req.body || {};
    if (species !== "DOG") throw new ApiError(422, "NO_MATCH", "This demo is available only for dogs.");
    if (!Number.isFinite(Number(weightKg)) || Number(weightKg) <= 0) {
      throw new ApiError(422, "INVALID_INPUT", "Enter a valid dog weight.", { weightKg: "A positive weight is required." });
    }
    const match = format === "WATER_ADDITIVE" ? products[1] : products[0];
    res.json({
      data: {
        matchedVariantId: match.id,
        ruleVersion: "demo-v1",
        eligibilityText: "Demo result only — final eligibility has not been approved.",
        warnings: ["Synthetic data; do not use for a real purchase decision."]
      }
    });
  } catch (error) {
    next(error);
  }
});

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
  res.json({ data: await cartWithTotals(cart) });
}));

app.delete("/api/v1/cart/items/:lineId", asyncRoute(async (req, res) => {
  const sessionId = sessionIdFor(req, res);
  const cart = await getCart(sessionId);
  cart.lines = cart.lines.filter((item) => item.lineId !== req.params.lineId);
  cart.updatedAt = new Date();
  await saveCart(cart);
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
  const cart = await cartWithTotals(await getCart(sessionId));
  if (!cart.lines.length) throw new ApiError(422, "EMPTY_CART", "Add a product before checkout.");

  const order = {
    orderId: `BRK-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`,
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
}

export async function start() {
  if (process.env.NODE_ENV === "production" && !process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required in production.");
  }
  if (process.env.NODE_ENV === "production" && (!process.env.WEB_ORIGIN || allowedOrigins.length === 0)) {
    throw new Error("WEB_ORIGIN must contain at least one deployed storefront origin.");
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
