import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

type ApiResult<T> = {
  data?: T;
  error?: { message?: string };
};

export function getApiOrigin() {
  const origin = process.env.API_BASE_URL || (process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:4000");
  if (!origin) throw new Error("Set API_BASE_URL to connect the web app to the API service.");
  return origin.replace(/\/$/, "");
}

export function isSameOriginRequest(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    const requestHosts = [request.headers.get("host"), requestUrl.host]
      .filter((host): host is string => Boolean(host));
    return originUrl.protocol === requestUrl.protocol &&
      requestHosts.some((host) => originUrl.host.toLowerCase() === host.toLowerCase());
  } catch {
    return false;
  }
}

export function getSessionId(request: NextRequest) {
  const cookieId = request.cookies.get("barko-session-id")?.value;
  return cookieId && /^[a-zA-Z0-9_-]{1,128}$/.test(cookieId) ? cookieId : randomUUID();
}

export function getAuthToken(request: NextRequest) {
  return request.cookies.get("barko-auth")?.value || "";
}

export function redirectWithSession(request: NextRequest, path: string, sessionId: string) {
  const response = NextResponse.redirect(new URL(path, request.url), 303);
  response.cookies.set("barko-session-id", sessionId, {
    httpOnly: false,
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production"
  });
  return response;
}

export async function requestSessionApi<T>(
  sessionId: string,
  path: string,
  init: RequestInit = {},
  authToken = ""
) {
  const headers = new Headers(init.headers);
  headers.set("X-Session-Id", sessionId);
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  if (init.body) headers.set("Content-Type", "application/json");

  const response = await fetch(`${getApiOrigin()}${path}`, {
    ...init,
    headers,
    cache: "no-store"
  });
  const body = await response.json() as ApiResult<T>;
  if (!response.ok || body.data === undefined) {
    throw new Error(body.error?.message || `API request failed (${response.status}).`);
  }
  return body.data;
}
