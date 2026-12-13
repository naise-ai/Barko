import { NextRequest } from "next/server";
import { getAuthToken, getSessionId, redirectWithSession, requestSessionApi } from "../../../lib/server-api";

type CartResponse = { id: string };

export async function POST(request: NextRequest) {
  const sessionId = getSessionId(request);
  const form = await request.formData();
  const productId = String(form.get("productId") || "");
  const quantity = Number(form.get("quantity") || 1);

  if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return redirectWithSession(request, "/cart?error=Invalid%20product%20or%20quantity.", sessionId);
  }

  try {
    await requestSessionApi<CartResponse>(sessionId, "/api/v1/cart", {
      method: "POST",
      body: JSON.stringify({ productId, quantity })
    }, getAuthToken(request));
    return redirectWithSession(request, "/cart?added=1", sessionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add this item to the cart.";
    return redirectWithSession(request, `/cart?error=${encodeURIComponent(message)}`, sessionId);
  }
}
