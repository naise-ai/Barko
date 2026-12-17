import { NextRequest, NextResponse } from "next/server";
import { getApiOrigin } from "../../../lib/api-origin";
import { getAuthToken, isSameOriginRequest } from "../../../lib/server-api";

async function forward(request: NextRequest, method: "GET" | "POST" | "PATCH" | "DELETE") {
  if (method !== "GET" && !isSameOriginRequest(request)) {
    return NextResponse.json({ error: { message: "Cross-origin requests are not allowed." } }, { status: 403 });
  }

  const token = getAuthToken(request);
  const id = request.nextUrl.searchParams.get("id");
  const query = method === "GET" ? request.nextUrl.searchParams.get("page") : null;
  const endpoint = method === "GET"
    ? `/api/v1/admin/content${query ? `?page=${encodeURIComponent(query)}` : ""}`
    : method === "DELETE" && id
      ? `/api/v1/admin/content/${encodeURIComponent(id)}`
      : "/api/v1/admin/content";
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (method === "POST" || method === "PATCH") headers.set("Content-Type", "application/json");

  try {
    const response = await fetch(`${getApiOrigin()}${endpoint}`, {
      method,
      headers,
      ...(method === "POST" || method === "PATCH" ? { body: await request.text() } : {}),
      cache: "no-store"
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch (error) {
    console.error("Could not reach the content API:", error);
    return NextResponse.json(
      { error: { message: "The content service is temporarily unavailable." } },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest) {
  return forward(request, "GET");
}

export async function POST(request: NextRequest) {
  return forward(request, "POST");
}

export async function PATCH(request: NextRequest) {
  return forward(request, "PATCH");
}

export async function DELETE(request: NextRequest) {
  return forward(request, "DELETE");
}
