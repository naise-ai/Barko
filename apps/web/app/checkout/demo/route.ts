import { NextRequest } from "next/server";
import { getAuthToken, getSessionId, redirectWithSession, requestSessionApi } from "../../../lib/server-api";
import type { DemoOrder } from "../../../lib/store-api";

export async function POST(request: NextRequest) {
  const sessionId = getSessionId(request);
  try {
    const order = await requestSessionApi<DemoOrder>(sessionId, "/api/v1/checkout/orders", {
      method: "POST"
    }, getAuthToken(request));
    const query = new URLSearchParams({
      orderId: order.orderId,
      totalPaise: String(order.totalPaise)
    });
    return redirectWithSession(request, `/checkout?${query}`, sessionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The demo order could not be recorded.";
    return redirectWithSession(request, `/checkout?error=${encodeURIComponent(message)}`, sessionId);
  }
}
