import mongoose from "mongoose";

const productSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  species: { type: String, required: true },
  productType: { type: String, required: true },
  status: { type: String, required: true },
  shortDescription: { type: String, required: true },
  pricePaise: { type: Number, required: true, min: 0 },
  currency: { type: String, required: true },
  packSize: { type: String, required: true },
  image: { type: String, required: true },
  approved: { type: Boolean, required: true },
  disclaimer: { type: String, required: true }
}, { timestamps: true, versionKey: false });

const cartLineSchema = new mongoose.Schema({
  lineId: { type: String, required: true },
  productId: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1, max: 10 }
}, { _id: false });

const cartSchema = new mongoose.Schema({
  cartId: { type: String, required: true, unique: true },
  sessionId: { type: String, required: true, unique: true },
  lines: { type: [cartLineSchema], default: [] },
  currency: { type: String, default: "INR" },
  updatedAt: { type: Date, default: Date.now }
}, { versionKey: false });

const orderLineSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  name: { type: String, required: true },
  quantity: { type: Number, required: true },
  pricePaise: { type: Number, required: true }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  status: { type: String, enum: ["DEMO_CREATED"], required: true },
  lines: { type: [orderLineSchema], required: true },
  subtotalPaise: { type: Number, required: true },
  shippingPaise: { type: Number, required: true },
  totalPaise: { type: Number, required: true },
  currency: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

const userSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordSalt: { type: String, required: true, select: false },
  passwordHash: { type: String, required: true, select: false },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

const passwordResetSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  otpHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  resendAt: { type: Date, required: true },
  attempts: { type: Number, required: true, default: 0 }
}, { versionKey: false });
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const activitySchema = new mongoose.Schema({
  activityId: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  type: { type: String, required: true },
  details: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true }
}, { versionKey: false });

const siteContentSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  page: { type: String, required: true, index: true },
  pageHeading: { type: String, default: "" },
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  summary: { type: String, required: true },
  body: { type: String, required: true },
  imageUrl: { type: String, default: "" },
  status: { type: String, enum: ["draft", "published"], required: true, default: "draft" },
  updatedAt: { type: Date, default: Date.now }
}, { timestamps: true, versionKey: false });

const siteSubmissionSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  type: { type: String, enum: ["contact", "application"], required: true, index: true },
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true },
  subject: { type: String, default: "" },
  message: { type: String, required: true },
  resumeUrl: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now, index: true }
}, { versionKey: false });

export const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
export const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);
export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
export const User = mongoose.models.User || mongoose.model("User", userSchema);
export const PasswordReset = mongoose.models.PasswordReset || mongoose.model("PasswordReset", passwordResetSchema);
export const Activity = mongoose.models.Activity || mongoose.model("Activity", activitySchema);
export const SiteContent = mongoose.models.SiteContent || mongoose.model("SiteContent", siteContentSchema);
export const SiteSubmission = mongoose.models.SiteSubmission || mongoose.model("SiteSubmission", siteSubmissionSchema);
