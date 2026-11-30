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
  status: { type: String, enum: ["DEMO_CREATED"], required: true },
  lines: { type: [orderLineSchema], required: true },
  subtotalPaise: { type: Number, required: true },
  shippingPaise: { type: Number, required: true },
  totalPaise: { type: Number, required: true },
  currency: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

export const Product = mongoose.models.Product || mongoose.model("Product", productSchema);
export const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);
export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
