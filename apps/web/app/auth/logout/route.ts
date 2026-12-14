import { NextRequest, NextResponse } from "next/server";
import { getApiOrigin } from "../../../lib/api-origin";
import { getAuthToken, isSameOriginRequest } from "../../../lib/server-api";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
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
