import { NextRequest, NextResponse } from "next/server";
import { verifyAuthToken } from "./lib/auth-token";
import { normalizeApiOrigin } from "./lib/api-origin";

function apiOrigin(request: NextRequest) {
  const origin = process.env.API_BASE_URL ||
    (process.env.NODE_ENV === "production" ? request.nextUrl.origin : "http://127.0.0.1:4000");
  return normalizeApiOrigin(origin);
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path === "/signin" || path === "/signup" || path === "/forgot-password" ||
      path === "/privacy" || path === "/terms" || path.startsWith("/auth/")) {
    return NextResponse.next();
  }

  const publicPages = new Set([
    "/", "/about", "/services", "/blog", "/careers", "/partners", "/testimonials",
    "/faqs", "/support", "/contact", "/guide", "/shop"
  ]);
  if (publicPages.has(path) || path.startsWith("/products/")) return NextResponse.next();

  const claims = verifyAuthToken(request.cookies.get("barko-auth")?.value);
  if (!claims) {
    const signIn = new URL("/signin", request.url);
    signIn.searchParams.set("next", `${path}${request.nextUrl.search}`);
    return NextResponse.redirect(signIn, 303);
  }

  if (path.startsWith("/admin") && claims.role !== "admin") {
    const signIn = new URL("/signin", request.url);
    signIn.searchParams.set("next", "/admin");
    signIn.searchParams.set("error", "Admin access is restricted to store administrators.");
    return NextResponse.redirect(signIn, 303);
  }
  if (!path.startsWith("/admin") && claims.role === "admin") {
    return NextResponse.redirect(new URL("/admin", request.url), 303);
  }

  const isPrefetch = request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch";
  const isDocumentRequest = !isPrefetch && (request.headers.get("rsc") === "1" ||
    request.headers.get("accept")?.includes("text/html"));
  if (isDocumentRequest) {
    try {
      const origin = apiOrigin(request);
      const tracked = await fetch(`${origin}/api/v1/activity`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${request.cookies.get("barko-auth")?.value}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ route: path }),
        cache: "no-store"
      });
      if (!tracked.ok) {
        return new NextResponse("Could not save this page activity. Please try again.", { status: 503 });
      }
    } catch {
      return new NextResponse("Activity tracking is temporarily unavailable.", { status: 503 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon.ico|.*\\.).*)"]
};
