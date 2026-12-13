import { NextRequest } from "next/server";
import { getAuthToken, getSessionId, redirectWithSession, requestSessionApi } from "../../../lib/server-api";
import type { Cart } from "../../../lib/store-api";

export async function POST(request: NextRequest) {
  const sessionId = getSessionId(request);
  const form = await request.formData();
  const lineId = String(form.get("lineId") || "");
  const quantity = Number(form.get("quantity"));

  if (!lineId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
    return redirectWithSession(request, "/cart?error=Invalid%20cart%20quantity.", sessionId);
  }

  try {
    await requestSessionApi<Cart>(sessionId, `/api/v1/cart/items/${encodeURIComponent(lineId)}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity })
    }, getAuthToken(request));
    return redirectWithSession(request, "/cart", sessionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update your cart.";
    return redirectWithSession(request, `/cart?error=${encodeURIComponent(message)}`, sessionId);
  }
}
