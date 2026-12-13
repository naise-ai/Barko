import { NextRequest } from "next/server";
import { getAuthToken, getSessionId, redirectWithSession, requestSessionApi } from "../../../lib/server-api";
import type { Cart } from "../../../lib/store-api";

export async function POST(request: NextRequest) {
  const sessionId = getSessionId(request);
  const form = await request.formData();
  const lineId = String(form.get("lineId") || "");
  if (!lineId) return redirectWithSession(request, "/cart?error=Missing%20cart%20item.", sessionId);

  try {
    await requestSessionApi<Cart>(sessionId, `/api/v1/cart/items/${encodeURIComponent(lineId)}`, {
      method: "DELETE"
    }, getAuthToken(request));
    return redirectWithSession(request, "/cart", sessionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not remove this cart item.";
    return redirectWithSession(request, `/cart?error=${encodeURIComponent(message)}`, sessionId);
  }
}
