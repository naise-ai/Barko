import { NextRequest, NextResponse } from "next/server";
import { getApiOrigin } from "./server-api";

type PasswordResetAction = "request" | "confirm";

export async function forwardPasswordReset(request: NextRequest, action: PasswordResetAction) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: { code: "INVALID_ORIGIN", message: "Cross-site requests are not allowed." } }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } }, { status: 400 });
  }

  try {
    const response = await fetch(`${getApiOrigin()}/api/v1/auth/password-reset/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const result = await response.json();
    return NextResponse.json(result, { status: response.status });
  } catch {
    return NextResponse.json({
      error: { code: "RESET_SERVICE_UNAVAILABLE", message: "Password reset service is temporarily unavailable." }
    }, { status: 503 });
  }
}
