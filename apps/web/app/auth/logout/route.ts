import { NextRequest, NextResponse } from "next/server";
import { getAuthToken, getApiOrigin } from "../../../lib/server-api";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-site sign-out requests are not allowed." }, { status: 403 });
  }
  let logoutError = false;
  try {
    const result = await fetch(`${getApiOrigin()}/api/v1/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getAuthToken(request)}` },
      cache: "no-store"
    });
    logoutError = !result.ok;
  } catch {
    logoutError = true;
  }
  const response = NextResponse.redirect(new URL(logoutError ? "/signin?logoutError=1" : "/signin", request.url), 303);
  response.cookies.set("barko-auth", "", {
    httpOnly: true,
    maxAge: 0,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });
  return response;
}
